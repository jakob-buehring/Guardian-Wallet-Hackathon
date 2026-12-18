import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { erc20Abi, formatUnits } from "viem";
import { KEYS, publicClient, SAFE_ADDRESS, USDC } from "./config.ts";
import { addSignature, execute, getSafe, proposePayment, proposeRaw, reject } from "./safe.ts";
import { getProposal, listProposals } from "./store.ts";

const app = new Hono();
app.use("*", cors());

function fail(c: { json: (body: { error: string }, status: 400 | 404) => Response }, err: unknown) {
  const error = err instanceof Error ? err.message : String(err);
  const status = /not found/i.test(error) ? 404 : 400;
  return c.json({ error }, status);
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
    const body = await c.req.json<{ reason?: string }>();
    if (!body.reason) throw new Error("Need reason");
    reject(c.req.param("id"), body.reason);
    return c.json(getProposal(c.req.param("id")));
  } catch (err) {
    return fail(c, err);
  }
});

app.post("/proposals/:id/execute", async (c) => {
  try {
    const txUrl = await execute(c.req.param("id"));
    return c.json({ txUrl });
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
serve({ fetch: app.fetch, port });
console.log(`wallet api on http://localhost:${port}`);
