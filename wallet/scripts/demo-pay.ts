import { ADDR } from "../src/config.ts";
import { addSignature, execute, proposePayment } from "../src/safe.ts";

const amountUsdc = process.argv[2] ?? "1";
const to = process.argv[3] ?? ADDR.shopper;

const proposed = await proposePayment({
  to,
  amountUsdc,
  memo: "demo-pay",
  proposer: "shopper",
});
console.log("proposed", proposed.id, proposed.safeTxHash);

await addSignature(proposed.id, "human");
console.log("signed human");

await addSignature(proposed.id, "guardian");
console.log("signed guardian");

const link = await execute(proposed.id);
console.log("executed", link);
