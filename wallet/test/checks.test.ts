// Offline: only decode, no RPC and no .env needed.
import assert from "node:assert/strict";
import { test } from "node:test";
import { encodeMultiSendData } from "@safe-global/protocol-kit";
import { encodeFunctionData, erc20Abi, maxUint256, parseUnits, type Hex } from "viem";
import { decode, GUARDIAN_ABI, type TxLike } from "../src/checks.ts";

const SAFE = "0x8F9EB3a1CFC2998768559225a113eF2950dD1565";
const USDC = "0x5425890298aed601595a70AB815c96711a31Bc65";
const SHOP = "0x000000000000000000000000000000000000bEEF";
const PHISHING = "0x00000000000000000000000000000000DeaDBeef";
const STRANGER = "0x1111111111111111111111111111111111111111";
const MULTISEND_CALL_ONLY = "0x9641d764fc13c8B624c04430C7356C1C7C8102e2";

const usdcTx = (data: Hex, operation = 0): TxLike => ({ to: USDC, value: "0", data, operation });
const transfer = (to: string) => encodeFunctionData({ abi: erc20Abi, functionName: "transfer", args: [to as Hex, parseUnits("12", 6)] });
const approveMax = (spender: string) => encodeFunctionData({ abi: erc20Abi, functionName: "approve", args: [spender as Hex, maxUint256] });

test("a USDC transfer to the shop is green", () => {
  const r = decode(usdcTx(transfer(SHOP)), SAFE);
  assert.equal(r.risk, "green");
  assert.equal(r.calls[0].functionName, "transfer");
  assert.match(r.reasons[0], /12 USDC to Demo Shop/);
});

test("a USDC transfer to a new address is yellow", () => {
  const r = decode(usdcTx(transfer(STRANGER)), SAFE);
  assert.equal(r.risk, "yellow");
  assert.match(r.reasons.join(" "), /isn't a known shop/);
});

test("approve(x, maxUint256) is red", () => {
  assert.equal(decode(usdcTx(approveMax(STRANGER)), SAFE).risk, "red");
  assert.equal(decode(usdcTx(approveMax(PHISHING)), SAFE).risk, "red");
});

test("setApprovalForAll(true) is red", () => {
  const data = encodeFunctionData({ abi: GUARDIAN_ABI, functionName: "setApprovalForAll", args: [STRANGER, true] });
  assert.equal(decode({ to: STRANGER, value: "0", data }, SAFE).risk, "red");
});

test("addOwnerWithThreshold on the Safe is red", () => {
  const data = encodeFunctionData({ abi: GUARDIAN_ABI, functionName: "addOwnerWithThreshold", args: [STRANGER, 1n] });
  const r = decode({ to: SAFE, value: "0", data, operation: 0 }, SAFE);
  assert.equal(r.risk, "red");
  assert.match(r.reasons.join(" "), /new owner/);
});

test("a delegatecall is red", () => {
  const r = decode(usdcTx(transfer(SHOP), 1), SAFE);
  assert.equal(r.risk, "red");
  assert.match(r.reasons.join(" "), /delegatecall/);
});

test("an unknown selector is red", () => {
  const r = decode(usdcTx("0xdeadbeef00000000000000000000000000000000000000000000000000000001"), SAFE);
  assert.equal(r.risk, "red");
  assert.equal(r.calls[0].functionName, null);
});

test("a multiSend hiding an approve(MAX) is red", () => {
  const batch = encodeMultiSendData([
    { to: USDC, value: "0", data: transfer(SHOP), operation: 0 },
    { to: USDC, value: "0", data: approveMax(STRANGER), operation: 0 },
  ]);
  const data = encodeFunctionData({ abi: [{ type: "function", name: "multiSend", stateMutability: "payable", inputs: [{ name: "transactions", type: "bytes" }], outputs: [] }], functionName: "multiSend", args: [batch as Hex] });
  const r = decode({ to: MULTISEND_CALL_ONLY, value: "0", data, operation: 1 }, SAFE);
  assert.equal(r.risk, "red");
  assert.deepEqual(r.calls.map((c) => c.functionName), ["transfer", "approve"]);
  assert.match(r.reasons.join(" "), /unlimited access/);
});

const ZERO = "0x0000000000000000000000000000000000000000";

test("a normal payment with all gas fields at zero stays green", () => {
  const tx = { ...usdcTx(transfer(SHOP)), baseGas: "0", gasPrice: "0", gasToken: ZERO, refundReceiver: ZERO };
  assert.equal(decode(tx, SAFE).risk, "green");
});

test("a hidden gas refund (gasPrice, baseGas, gasToken or refundReceiver) is red", () => {
  const base = usdcTx(transfer(SHOP));
  for (const extra of [{ gasPrice: "1" }, { baseGas: "1000" }, { gasToken: USDC }, { refundReceiver: STRANGER }]) {
    const r = decode({ ...base, ...extra }, SAFE);
    assert.equal(r.risk, "red", JSON.stringify(extra));
    assert.match(r.reasons.join(" "), /gas refund/);
  }
});
