import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { erc20Abi, formatUnits } from "viem";
import { KEYS, publicClient, SAFE_ADDRESS, USDC } from "./config.ts";
import { addSignature, execute, getSafe, proposePayment, proposeRaw, reject } from "./safe.ts";
import { getProposal, listProposals, onProposalCreated } from "./store.ts";
import { addEvent, listEvents } from "./events.ts";
import { register as registerShop } from "./shop.ts";
import { onExecuted, register as registerGiftcards } from "./giftcards.ts";
import { register as registerPages } from "./pages.ts";
import { startGuardian, startShopper } from "./agents.ts";
import { warmUp } from "./agent-runner.ts";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const app = new Hono();
app.use("*", cors());

function fail(c: { json: (body: { error: string }, status: 400 | 404) => Response }, err: unknown) {
  const error = err instanceof Error ? err.message : String(err);
  const status = /not found/i.test(error) ? 404 : 400;
  return c.json({ error }, status);
}

// Test dashboard: open http://localhost:3001 to start the agent, see the live log and click through proposals.
const dashboardFile = resolve(dirname(fileURLToPath(import.meta.url)), "../public/index.html");
app.get("/", (c) => c.html(readFileSync(dashboardFile, "utf8")));

registerShop(app);
registerGiftcards(app);
registerPages(app);

// On-chain proof for the app: block, gas paid in AVAX and who sent it.
app.get("/tx/:hash", async (c) => {
  try {
    const hash = c.req.param("hash");
    if (!/^0x[0-9a-fA-F]{64}$/.test(hash)) throw new Error("Bad tx hash");
    const r = await publicClient.getTransactionReceipt({ hash: hash as `0x${string}` });
    const fee = r.gasUsed * r.effectiveGasPrice;
    return c.json({ status: r.status, blockNumber: r.blockNumber.toString(), gasUsed: r.gasUsed.toString(), feeAvax: formatUnits(fee, 18), from: r.from, to: r.to, chainId: 43113 });
  } catch (err) {
    return fail(c, err);
  }
});

app.get("/events", (c) => {
  const since = c.req.query("since");
  return c.json(listEvents(since === undefined ? undefined : Number(since)));
});

app.post("/events", async (c) => {
  try {
    const b = await c.req.json<{ agent?: string; type?: string; text?: string; data?: unknown }>();
    const agents = ["shopper", "guardian", "human", "system"];
    const types = ["thought", "tool_call", "tool_result", "verdict", "wallet"];
    if (!b.agent || !agents.includes(b.agent) || !b.type || !types.includes(b.type) || !b.text) {
      throw new Error("Need agent (shopper|guardian|human|system), type (thought|tool_call|tool_result|verdict|wallet), text");
    }
    return c.json(addEvent({ agent: b.agent as never, type: b.type as never, text: b.text, data: b.data }));
  } catch (err) {
    return fail(c, err);
  }
});

// Starts the Shopping agent in the background. Watch GET /events for its steps.
app.post("/agents/shopper", async (c) => {
  try {
    const b = await c.req.json<{ task?: string; mode?: string }>();
    if (!b.task) throw new Error("Need task");
    startShopper(b.task, b.mode === "giftcard" ? "giftcard" : "shop");
    return c.json({ started: true });
  } catch (err) {
    return fail(c, err);
  }
});

// Starts the Guardian agent for one proposal in the background. Watch GET /events.
// New proposals already start it themselves (see onProposalCreated below): then this answers started: false.
app.post("/agents/guardian/:id", (c) => {
  try {
    return c.json(startGuardian(c.req.param("id")) ? { started: true } : { started: false, reason: "Guardian already running or done" });
  } catch (err) {
    return fail(c, err);
  }
});

// Every new proposal (app, extension, Shopping agent, gift card order) gets the Guardian exactly once, right after
// it is saved. AUTO_GUARDIAN=off turns this off for scripts/demo.ts, which starts the Guardian itself.
if (process.env.AUTO_GUARDIAN !== "off") {
  onProposalCreated((p) =>
    setTimeout(() => {
      try {
        startGuardian(p.id);
      } catch (err) {
        addEvent({ agent: "guardian", type: "thought", text: `Guardian could not start: ${err instanceof Error ? err.message : String(err)}` });
      }
    }, 0),
  );
}

app.get("/health", (c) => c.json({ ok: true }));

app.get("/safe", async (c) => {
  try {
    const safe = await getSafe(KEYS.shopper);
    const usdc = await publicClient.readContract({
      address: USDC,
      abi: erc20Abi,
      functionName: "balanceOf",
      args: [SAFE_ADDRESS as `0x${string}`],
    });
    return c.json({
      address: await safe.getAddress(),
      owners: await safe.getOwners(),
      threshold: await safe.getThreshold(),
      nonce: await safe.getNonce(),
      usdcBalance: formatUnits(usdc, 6),
    });
  } catch (err) {
    return fail(c, err);
  }
});

app.get("/proposals", (c) => {
  const proposals = listProposals().slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return c.json(proposals);
});

app.get("/proposals/:id", (c) => {
  try {
    return c.json(getProposal(c.req.param("id")));
  } catch (err) {
    return fail(c, err);
  }
});

app.post("/proposals", async (c) => {
  try {
    const body = await c.req.json<{ to?: string; amountUsdc?: string; memo?: string; proposer?: "shopper" | "human" }>();
    if (!body.to || !body.amountUsdc || body.memo === undefined || !body.proposer) {
      throw new Error("Need to, amountUsdc, memo, proposer");
    }
    return c.json(await proposePayment({ to: body.to, amountUsdc: body.amountUsdc, memo: body.memo, proposer: body.proposer }));
  } catch (err) {
    return fail(c, err);
  }
});

app.post("/proposals/raw", async (c) => {
  try {
    const body = await c.req.json<{ to?: string; data?: string; value?: string; memo?: string; proposer?: "shopper" | "human" }>();
    if (!body.to || !body.data || body.memo === undefined || !body.proposer) {
      throw new Error("Need to, data, memo, proposer");
    }
    return c.json(
      await proposeRaw({ to: body.to, data: body.data, value: body.value, memo: body.memo, proposer: body.proposer }),
    );
  } catch (err) {
    return fail(c, err);
  }
});

app.post("/proposals/:id/sign", async (c) => {
  try {
    const body = await c.req.json<{ role?: "human" | "guardian" }>();
    if (body.role !== "human" && body.role !== "guardian") throw new Error('role must be "human" or "guardian"');
    await addSignature(c.req.param("id"), body.role);
    return c.json(getProposal(c.req.param("id")));
  } catch (err) {
    return fail(c, err);
  }
});

app.post("/proposals/:id/reject", async (c) => {
  try {
    const body = await c.req.json<{ reason?: string; actor?: "guardian" | "human" }>();
    if (!body.reason) throw new Error("Need reason");
    reject(c.req.param("id"), body.reason, body.actor === "human" ? "human" : "guardian");
    return c.json(getProposal(c.req.param("id")));
  } catch (err) {
    return fail(c, err);
  }
});

app.post("/proposals/:id/execute", async (c) => {
  try {
    const txUrl = await execute(c.req.param("id"));
    const order = onExecuted(getProposal(c.req.param("id")));
    return c.json(order ? { txUrl, order } : { txUrl });
  } catch (err) {
    return fail(c, err);
  }
});

try {
  const m = await import("./review-routes.ts");
  m.register(app);
} catch (err) {
  const code = err && typeof err === "object" && "code" in err ? String(err.code) : "";
  if (code !== "ERR_MODULE_NOT_FOUND" && code !== "MODULE_NOT_FOUND") throw err;
  console.log("guardian review routes not installed");
}

const port = Number(process.env.WALLET_PORT || 3001);
// The API can sign with all three test keys, so it listens on this machine only (venue Wi-Fi!).
// Set WALLET_HOST=0.0.0.0 only if another laptop must reach it, and only on a trusted network.
const hostname = process.env.WALLET_HOST || "127.0.0.1";
serve({ fetch: app.fetch, port, hostname });
console.log(`wallet api on http://${hostname}:${port}`);
if (process.env.NO_GROK_WARMUP !== "1") warmUp(); // start Grok's background service now, not at the first agent run
