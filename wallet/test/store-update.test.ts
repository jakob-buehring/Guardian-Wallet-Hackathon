import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync, unlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";

const dataFile = join(tmpdir(), `wallet-proposals-${randomUUID()}.json`);
process.env.WALLET_DATA_FILE = dataFile;

const { getProposal, saveProposal, updateProposal } = await import("../src/store.ts");
const { reject } = await import("../src/safe.ts");
const { addEvent, listEvents } = await import("../src/events.ts");
type Proposal = import("../src/store.ts").Proposal;

after(() => {
  if (existsSync(dataFile)) unlinkSync(dataFile);
});

function make(status: Proposal["status"]): Proposal {
  return {
    id: randomUUID(),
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
    memo: "t",
    status,
    createdAt: "2026-12-18T00:00:00.000Z",
    kind: "payment",
    history: [],
  };
}

test("two updates do not overwrite each other", () => {
  const p = make("pending");
  saveProposal(p);
  updateProposal(p.id, (x) => void (x.signatures["0xHuman"] = "0x01"));
  updateProposal(p.id, (x) => void (x.signatures["0xGuardian"] = "0x02"));
  assert.deepEqual(Object.keys(getProposal(p.id).signatures), ["0xHuman", "0xGuardian"]);
});

test("a throwing update leaves the proposal untouched", () => {
  const p = make("pending");
  saveProposal(p);
  assert.throws(() => updateProposal(p.id, (x) => { x.status = "rejected"; throw new Error("boom"); }), /boom/);
  assert.equal(getProposal(p.id).status, "pending");
});

test("an executed proposal cannot be rejected", () => {
  const p = make("executed");
  saveProposal(p);
  assert.throws(() => reject(p.id, "too late"), /is executed/);
  assert.equal(getProposal(p.id).status, "executed");
});

test("events: since returns only newer entries", () => {
  const first = addEvent({ agent: "system", type: "wallet", text: "a" });
  addEvent({ agent: "system", type: "wallet", text: "b" });
  assert.deepEqual(listEvents(first.index).map((e) => e.text), ["b"]);
});
