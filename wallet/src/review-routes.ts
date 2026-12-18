// Guardian routes: one per Guardian tool (used by the Guardian agent's MCP tools) plus the one-shot review.
import type { Hono } from "hono";
import { SAFE_ADDRESS } from "./config.ts";
import { checkRecipient, simulate } from "./checks.ts";
import { guardianApprove, decodeProposal, recordVerdict, review } from "./review.ts";
import { reject } from "./safe.ts";
import { getProposal } from "./store.ts";

// Decoded calls hold bigint arguments, which JSON cannot carry: turn them into strings.
const plain = (v: unknown) => JSON.parse(JSON.stringify(v, (_k, x) => (typeof x === "bigint" ? x.toString() : x)));

export function register(app: Hono) {
  const fail = (c: { json: (b: { error: string }, s: 400 | 404) => Response }, err: unknown) => {
    const error = err instanceof Error ? err.message : String(err);
    return c.json({ error }, /not found/i.test(error) ? 404 : 400);
  };

  app.get("/proposals/:id/decode", (c) => {
    try {
      return c.json(plain(decodeProposal(getProposal(c.req.param("id")))));
    } catch (err) {
      return fail(c, err);
    }
  });

  app.get("/proposals/:id/simulate", async (c) => {
    try {
      return c.json(plain(await simulate(getProposal(c.req.param("id")).txData, SAFE_ADDRESS)));
    } catch (err) {
      return fail(c, err);
    }
  });

  app.get("/recipient/:address", async (c) => c.json(await checkRecipient(c.req.param("address"), SAFE_ADDRESS)));

  app.post("/proposals/:id/review", async (c) => {
    try {
      return c.json(await review(c.req.param("id")));
    } catch (err) {
      return fail(c, err);
    }
  });

  app.post("/proposals/:id/guardian-approve", async (c) => {
    try {
      await guardianApprove(c.req.param("id"));
      return c.json(getProposal(c.req.param("id")));
    } catch (err) {
      return fail(c, err);
    }
  });

  app.post("/proposals/:id/guardian-reject", async (c) => {
    try {
      const body = await c.req.json<{ reason?: string }>();
      if (!body.reason) throw new Error("Need reason");
      recordVerdict(c.req.param("id"), "red", [body.reason]);
      reject(c.req.param("id"), body.reason, "guardian");
      return c.json(getProposal(c.req.param("id")));
    } catch (err) {
      return fail(c, err);
    }
  });

  // The Guardian agent hands the decision to the human: stored as a yellow verdict with its question.
  app.post("/proposals/:id/guardian-ask", async (c) => {
    try {
      const body = await c.req.json<{ question?: string }>();
      if (!body.question) throw new Error("Need question");
      recordVerdict(c.req.param("id"), "yellow", [body.question]);
      return c.json(getProposal(c.req.param("id")));
    } catch (err) {
      return fail(c, err);
    }
  });
}
