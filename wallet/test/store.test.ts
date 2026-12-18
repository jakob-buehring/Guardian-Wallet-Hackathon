import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync, unlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";

const dataFile = join(tmpdir(), `wallet-proposals-${randomUUID()}.json`);
process.env.WALLET_DATA_FILE = dataFile;

const { getProposal, saveProposal } = await import("../src/store.ts");
const { addSignature, proposePayment } = await import("../src/safe.ts");
type Proposal = import("../src/store.ts").Proposal;

after(() => {
  if (existsSync(dataFile)) unlinkSync(dataFile);
});

test("proposal round-trips through the store", () => {
  const proposal: Proposal = {
    id: crypto.randomUUID(),
    safeTxHash: "0xabc",
    txData: {
      to: "0x5425890298aed601595a70AB815c96711a31Bc65",
      value: "0",
      data: "0x",
      operation: "0",
      safeTxGas: "0",
      baseGas: "0",
      gasPrice: "0",
      gasToken: "0x0000000000000000000000000000000000000000",
      refundReceiver: "0x0000000000000000000000000000000000000000",
      nonce: "0",
    },
    signatures: {},
    proposer: "shopper",
    to: "0x033d100734BF92Caae813b54B0Fe24ab6De18Db8",
    amountUsdc: "1",
    memo: "round-trip",
    status: "pending",
    createdAt: "2026-12-18T00:00:00.000Z",
    kind: "payment",
    history: [],
  };
  saveProposal(proposal);
  assert.deepEqual(getProposal(proposal.id), proposal);
});

test("old proposals without kind or history still load", () => {
  const proposal = {
    id: crypto.randomUUID(),
    safeTxHash: "0xdef",
    txData: {
      to: "0x5425890298aed601595a70AB815c96711a31Bc65",
      value: "0",
      data: "0x",
      operation: "0",
      safeTxGas: "0",
      baseGas: "0",
      gasPrice: "0",
      gasToken: "0x0000000000000000000000000000000000000000",
      refundReceiver: "0x0000000000000000000000000000000000000000",
      nonce: "0",
    },
    signatures: {},
    proposer: "shopper" as const,
    to: "0x033d100734BF92Caae813b54B0Fe24ab6De18Db8",
    amountUsdc: "1",
    memo: "legacy",
    status: "pending" as const,
    createdAt: "2026-12-18T00:00:00.000Z",
  };
  saveProposal(proposal as Proposal);
  const loaded = getProposal(proposal.id);
  assert.equal(loaded.kind, "payment");
  assert.deepEqual(loaded.history, []);
});

test("addSignature refuses a tampered safeTxHash", async () => {
  const { id } = await proposePayment({
    to: "0x033d100734BF92Caae813b54B0Fe24ab6De18Db8",
    amountUsdc: "1",
    memo: "tamper",
    proposer: "shopper",
  });
  const proposal = getProposal(id);
  proposal.safeTxHash = "0x" + "11".repeat(32);
  saveProposal(proposal);
  await assert.rejects(() => addSignature(id, "human"), /differs from stored/);
});
