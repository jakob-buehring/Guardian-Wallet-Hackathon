import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync, unlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";

const dataFile = join(tmpdir(), `wallet-proposals-${randomUUID()}.json`);
process.env.WALLET_DATA_FILE = dataFile;

const { encodeFunctionData, erc20Abi, maxUint256 } = await import("viem");
const { USDC, ADDR } = await import("../src/config.ts");
const { addSignature, proposePayment, proposeRaw } = await import("../src/safe.ts");
const { assess, guardianApprove, review } = await import("../src/review.ts");
const { getProposal } = await import("../src/store.ts");

const SHOP = "0x000000000000000000000000000000000000bEEF";
const PHISHER = "0x00000000000000000000000000000000DeaDBeef";

after(() => {
  if (existsSync(dataFile)) unlinkSync(dataFile);
});

test("phishing approve(MAX) is red, rejected, and never simulated", async () => {
  const data = encodeFunctionData({ abi: erc20Abi, functionName: "approve", args: [PHISHER, maxUint256] });
  const { id } = await proposeRaw({ to: USDC, data, memo: "phish", proposer: "shopper" });
  const r = await review(id);
  assert.equal(r.verdict, "red");
  assert.equal(r.action, "rejected");
  assert.ok(!r.tools.includes("simulate_transaction"));
  assert.equal(getProposal(id).status, "rejected");
  await assert.rejects(() => guardianApprove(id), /is rejected/);
});

test("normal payment to the known shop is green and the Guardian signs", async () => {
  const { id } = await proposePayment({ to: SHOP, amountUsdc: "3", memo: "paper", proposer: "shopper" });
  const r = await review(id);
  assert.equal(r.verdict, "green");
  assert.equal(r.action, "signed");
  assert.ok(r.tools.includes("simulate_transaction"));
  const p = getProposal(id);
  assert.deepEqual(Object.keys(p.signatures).map((a) => a.toLowerCase()), [ADDR.guardian.toLowerCase()]);
  assert.equal(p.guardian?.verdict, "green");
});

test("a new recipient is yellow: the Guardian waits and refuses to sign before the human", async () => {
  const { id } = await proposePayment({ to: ADDR.shopper, amountUsdc: "1", memo: "unknown", proposer: "shopper" });
  const r = await review(id);
  assert.equal(r.verdict, "yellow");
  assert.equal(r.action, "waiting_for_human");
  await assert.rejects(() => guardianApprove(id), /Needs the human first/);
  await addSignature(id, "human");
  await guardianApprove(id);
  assert.equal(Object.keys(getProposal(id).signatures).length, 2);
});

test("a payment over the budget is yellow even to a known shop", async () => {
  const { id } = await proposePayment({ to: SHOP, amountUsdc: "25", memo: "big", proposer: "shopper" });
  const r = await assess(id);
  assert.equal(r.verdict, "yellow");
  assert.ok(r.reasons.some((x) => /budget/.test(x)));
});
