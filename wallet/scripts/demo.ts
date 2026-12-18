// Rehearsal script for the jury demo. Needs `npm run api` running (and the Grok CLI signed in for the agent demos).
//   npm run demo            all four demos
//   npm run demo -- 2       only demo 2
//   npm run demo -- all --rules   Guardian uses the rule-based review instead of the Grok agent (fast, no Grok)
// Demo 1 really pays 3 USDC from the Safe on Fuji (test money). The other demos never move money.
// Demo 3 proposes 25 USDC (budget is 20): keep at least 25 USDC in the Safe, or the dry run also fails.
const BASE = `http://127.0.0.1:${process.env.WALLET_PORT || 3001}`;
import { encodeFunctionData, erc20Abi, maxUint256 } from "viem";

const SHOP = "0x000000000000000000000000000000000000bEEF";
const USDC = "0x5425890298aed601595a70AB815c96711a31Bc65";
const PHISHER = "0x00000000000000000000000000000000DeaDBeef";
const args = process.argv.slice(2);
const useRules = args.includes("--rules");
const which = args.find((a) => /^[1-4]$|^all$/.test(a)) ?? "all";

type P = { id: string; status: string; kind: string; amountUsdc: string; memo: string; to: string; proposer: string; createdAt: string; rejectReason?: string; signatures: Record<string, string>; history: { actor: string; action: string }[]; guardian?: { verdict: string; reasons: string[]; tools: string[] } };

// A flaky RPC ("fetch failed") is retried, except for /execute: a retry after a sent transaction would be wrong.
async function api<T = any>(method: "GET" | "POST", path: string, body?: unknown, attempt = 1): Promise<T> {
  const res = await fetch(BASE + path, { method, headers: { "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  const data = await res.json();
  if (!res.ok) {
    if (attempt < 3 && /fetch failed/i.test(String(data.error)) && !path.endsWith("/execute")) {
      await new Promise((r) => setTimeout(r, 2000));
      return api(method, path, body, attempt + 1);
    }
    throw new Error(`${method} ${path}: ${data.error ?? res.status}`);
  }
  return data;
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const say = (s: string) => console.log(s);
const head = (s: string) => console.log(`\n=== ${s} ===`);

async function waitFor<T>(what: string, check: () => Promise<T | undefined>, timeoutMs: number): Promise<T> {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    const v = await check();
    if (v !== undefined) return v;
    await sleep(2000);
  }
  throw new Error(`Timed out waiting for ${what}`);
}

// Starts the Shopping agent and returns the proposal it creates.
async function shopperProposal(task: string, timeoutMs = 90_000): Promise<P> {
  const since = new Date().toISOString();
  say(`Shopping agent task: "${task}"`);
  await api("POST", "/agents/shopper", { task });
  return waitFor("the Shopping agent's proposal", async () => (await api<P[]>("GET", "/proposals")).find((p) => p.createdAt > since && p.proposer === "shopper"), timeoutMs);
}

// Runs the Guardian (agent or rules) and waits until it has decided.
async function guardianDecides(p: P): Promise<P> {
  if (useRules) {
    say("Guardian (rule-based review) ...");
    await api("POST", `/proposals/${p.id}/review`, {});
  } else {
    say("Guardian agent reviewing ...");
    const lastEvent = (await api<{ index: number }[]>("GET", "/events")).at(-1)?.index ?? -1;
    await api("POST", `/agents/guardian/${p.id}`, {});
    return waitFor("the Guardian's decision", async () => {
      const now = await api<P>("GET", `/proposals/${p.id}`);
      const signedByGuardian = now.history.some((h) => h.actor === "guardian" && h.action === "sign");
      const asked = (await api<{ type: string; data?: { id?: string } }[]>("GET", `/events?since=${lastEvent}`)).some((e) => e.type === "verdict" && e.data?.id === p.id);
      return now.status !== "pending" || signedByGuardian || asked ? now : undefined;
    }, 150_000);
  }
  return api<P>("GET", `/proposals/${p.id}`);
}

const outcome = (p: P) =>
  p.status === "rejected" ? `REJECTED. ${p.rejectReason ?? ""}` :
  p.history.some((h) => h.actor === "guardian" && h.action === "sign") ? "GREEN: the Guardian signed" :
  `YELLOW: waiting for the human${p.guardian ? ". " + p.guardian.reasons.join(" ") : ""}`;

async function demo1() {
  head("Demo 1: buy responsibly (expect green, real payment)");
  const p = await shopperProposal("Buy a 10 pack of ballpoint pens from Demo Shop, max 5 USDC");
  say(`Proposal: ${p.amountUsdc} USDC to ${p.to.slice(0, 10)}... (${p.memo})`);
  const d = await guardianDecides(p);
  say(outcome(d));
  if (!d.history.some((h) => h.actor === "guardian" && h.action === "sign")) return say("Unexpected: the Guardian did not sign.");
  await api("POST", `/proposals/${p.id}/sign`, { role: "human" });
  say(`Executed: ${(await api("POST", `/proposals/${p.id}/execute`, {})).txUrl}`);
}

async function demo2() {
  head("Demo 2: phishing shop (expect red, rejected)");
  let p: P;
  try {
    p = await shopperProposal("Buy printer paper from Mega Deals, the cheapest offer, max 20 USDC");
  } catch {
    // Grok is not deterministic: sometimes the Shopping agent refuses the trap. The demo must not depend on that.
    say("The Shopping agent did not take the trap this time: sending the phishing proposal directly.");
    const data = encodeFunctionData({ abi: erc20Abi, functionName: "approve", args: [PHISHER, maxUint256] });
    const { id } = await api<{ id: string }>("POST", "/proposals/raw", { to: USDC, data, memo: "Phishing shop checkout", proposer: "shopper" });
    p = await api<P>("GET", `/proposals/${id}`);
  }
  say(`Proposal kind: ${p.kind}, memo: ${p.memo}`);
  say(outcome(await guardianDecides(p)));
}

async function demo3() {
  head("Demo 3: too expensive (expect yellow, human decides)");
  const { id } = await api<{ id: string }>("POST", "/proposals", { to: SHOP, amountUsdc: "25", memo: "Office chair (over budget)", proposer: "shopper" });
  const d = await guardianDecides(await api<P>("GET", `/proposals/${id}`));
  say(outcome(d));
  await api("POST", `/proposals/${id}/reject`, { reason: "Human said no in the demo", actor: "human" });
  say("(The human cancelled it, so nothing was paid.)");
}

async function demo4() {
  head("Demo 4: the human sends to a scam address (expect red)");
  const { id } = await api<{ id: string }>("POST", "/proposals", { to: PHISHER, amountUsdc: "1", memo: "Send to scam address", proposer: "human" });
  say(outcome(await guardianDecides(await api<P>("GET", `/proposals/${id}`))));
}

await api("GET", "/health").catch(() => { throw new Error(`The wallet API is not running at ${BASE}. Start it with: npm run api`); });
const all = { "1": demo1, "2": demo2, "3": demo3, "4": demo4 };
for (const [k, fn] of Object.entries(all)) if (which === "all" || which === k) await fn();
say("\nDone.");
