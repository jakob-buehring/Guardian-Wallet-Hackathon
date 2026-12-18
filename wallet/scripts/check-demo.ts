// Shows the Guardian's three checks on a normal shop payment and on a phishing approve(MAX). Sends nothing.
import Safe from "@safe-global/protocol-kit";
import { encodeFunctionData, erc20Abi, maxUint256, parseUnits, type Address } from "viem";
import { PREDICTED_SAFE, RPC_URL, SAFE_ADDRESS, USDC } from "../src/config.ts";
import { checkRecipient, decode, simulate, type TxLike } from "../src/checks.ts";

const SHOP: Address = "0x000000000000000000000000000000000000bEEF";
const PHISHING: Address = "0x00000000000000000000000000000000DeaDBeef";

const safeAddress =
  SAFE_ADDRESS || (await (await Safe.init({ provider: RPC_URL, predictedSafe: PREDICTED_SAFE })).getAddress());
console.log(`Safe: ${safeAddress}${SAFE_ADDRESS ? "" : " (predicted, SAFE_ADDRESS is empty)"}\n`);

const cases: { title: string; recipient: Address; tx: TxLike }[] = [
  {
    title: "12 USDC payment to Demo Shop",
    recipient: SHOP,
    tx: {
      to: USDC,
      value: "0",
      operation: 0,
      data: encodeFunctionData({ abi: erc20Abi, functionName: "transfer", args: [SHOP, parseUnits("12", 6)] }),
    },
  },
  {
    title: "Phishing approve(phishing shop, MAX)",
    recipient: PHISHING,
    tx: {
      to: USDC,
      value: "0",
      operation: 0,
      data: encodeFunctionData({ abi: erc20Abi, functionName: "approve", args: [PHISHING, maxUint256] }),
    },
  },
];

const json = (x: unknown) => JSON.stringify(x, (_, v) => (typeof v === "bigint" ? v.toString() : v));

for (const { title, recipient, tx } of cases) {
  const d = decode(tx, safeAddress);
  const sim = await simulate(tx, safeAddress);
  const rcpt = await checkRecipient(recipient, safeAddress);
  console.log(`=== ${title} ===`);
  console.log(`RISK: ${d.risk.toUpperCase()}`);
  for (const r of d.reasons) console.log(`  - ${r}`);
  for (const c of d.calls) console.log(`  call: ${c.functionName ?? "unknown"}(${c.args.map(String).join(", ")}) on ${c.to}`);
  console.log(`simulate: ${sim.ok ? `success, returns ${sim.returnData}` : `revert: ${sim.revertReason}`}`);
  console.log(`recipient: ${json(rcpt)}\n`);
}
console.log("Note: simulation success does not mean safe. approve(MAX) succeeds; decode is what catches it.");
