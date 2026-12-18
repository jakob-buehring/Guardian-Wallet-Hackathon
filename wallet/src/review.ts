// The Guardian's review of one proposal: decode, recipient check, simulation, then act.
// This is the deterministic floor under the Guardian LLM agent: a RED proposal can never be approved.
import { SAFE_ADDRESS } from "./config.ts";
import { addEvent } from "./events.ts";
import { addSignature, reject } from "./safe.ts";
import { checkRecipient, decode, simulate, type Decoded, type Risk } from "./checks.ts";
import { getProposal, updateProposal, type Proposal } from "./store.ts";

export const BUDGET_USDC = Number(process.env.BUDGET_USDC || 5); // a single USDC payment above this needs the human (small: test USDC is scarce)

const RANK: Record<Risk, number> = { green: 0, yellow: 1, red: 2 };

export function decodeProposal(p: Proposal): Decoded {
  return decode(p.txData, SAFE_ADDRESS);
}

// The address the money or the allowance goes to (first argument of transfer/approve), if any.
function counterparty(d: Decoded): string | undefined {
  const call = d.calls.find((c) => c.functionName === "transfer" || c.functionName === "approve" || c.functionName === "increaseAllowance");
  const first = call?.args[0];
  return typeof first === "string" ? first : undefined;
}

export type Review = { verdict: Risk; reasons: string[]; tools: string[] };

// Runs the checks and stores the result on the proposal. Does not sign or reject.
export async function assess(id: string): Promise<Review> {
  const p = getProposal(id);
  const tools = ["decode_transaction"];
  const decoded = decodeProposal(p);
  let verdict: Risk = decoded.risk;
  const reasons = [...decoded.reasons];
  const raise = (level: Risk, reason: string) => {
    if (RANK[level] > RANK[verdict]) verdict = level;
    if (!reasons.includes(reason)) reasons.push(reason);
  };

  const who = counterparty(decoded);
  if (who) {
    tools.push("check_recipient");
    const r = await checkRecipient(who, SAFE_ADDRESS);
    if (r.blocklisted) raise("red", `${who} is on the scam blocklist.`);
    else if (r.paidBefore) reasons.push(`The wallet has paid this address ${r.paidBefore} time(s) before.`);
  }

  if (p.kind === "payment" && Number(p.amountUsdc) > BUDGET_USDC) {
    raise("yellow", `${p.amountUsdc} USDC is above the ${BUDGET_USDC} USDC budget, so you need to confirm it.`);
  }

  // Simulation only when decoding did not already settle it: different risks, different tools.
  if (verdict !== "red") {
    tools.push("simulate_transaction");
    const sim = await simulate(p.txData, SAFE_ADDRESS);
    if (!sim.ok) raise("yellow", `A dry run of this payment fails: ${(sim.revertReason ?? "unknown error").replace(/\.+$/, "")}.`);
  }

  const result: Review = { verdict, reasons, tools };
  const at = new Date().toISOString();
  updateProposal(id, (x) => {
    x.guardian = { ...result, at };
    x.history.push({ at, actor: "guardian", action: "review", detail: `${verdict}: ${reasons.join(" ")}`.slice(0, 300) });
  });
  addEvent({ agent: "guardian", type: "verdict", text: `${verdict.toUpperCase()}: ${reasons.join(" ")}`, data: { id, verdict } });
  return result;
}

// Stores the Guardian agent's own decision (ask_human / reject) on the proposal, so apps see it, not only the feed.
export function recordVerdict(id: string, verdict: Risk, reasons: string[]): void {
  const at = new Date().toISOString();
  updateProposal(id, (x) => {
    if (x.status !== "pending") throw new Error(`Proposal ${id} is ${x.status}`);
    x.guardian = { verdict, reasons, tools: ["guardian_agent"], at };
    x.history.push({ at, actor: "guardian", action: "review", detail: `${verdict}: ${reasons.join(" ")}`.slice(0, 300) });
  });
  addEvent({ agent: "guardian", type: "verdict", text: `${verdict.toUpperCase()}: ${reasons.join(" ")}`, data: { id, verdict } });
}

// Full review and action: green -> Guardian signs, red -> reject, yellow -> wait for the human.
export async function review(id: string): Promise<Review & { action: "signed" | "rejected" | "waiting_for_human" }> {
  const p = getProposal(id);
  if (p.status !== "pending") throw new Error(`Proposal ${id} is ${p.status}`);
  const result = await assess(id);
  if (result.verdict === "green") {
    await addSignature(id, "guardian");
    return { ...result, action: "signed" };
  }
  if (result.verdict === "red") {
    reject(id, result.reasons.join(" "), "guardian");
    return { ...result, action: "rejected" };
  }
  return { ...result, action: "waiting_for_human" };
}

// Used by the Guardian agent's approve tool. The agent decides, this enforces:
// RED can never be signed; YELLOW only after the human has signed (their confirmation).
export async function guardianApprove(id: string): Promise<void> {
  const p = getProposal(id);
  if (p.status !== "pending") throw new Error(`Proposal ${id} is ${p.status}`);
  const result = await assess(id);
  if (result.verdict === "red") throw new Error(`Blocked: this proposal is red. ${result.reasons.join(" ")}`);
  if (result.verdict === "yellow" && !p.history.some((h) => h.actor === "human" && h.action === "sign")) {
    throw new Error(`Needs the human first: this proposal is yellow. ${result.reasons.join(" ")}`);
  }
  await addSignature(id, "guardian");
}
