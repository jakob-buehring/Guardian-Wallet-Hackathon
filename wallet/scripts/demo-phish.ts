import { encodeFunctionData, erc20Abi, maxUint256 } from "viem";
import { USDC } from "../src/config.ts";

const port = process.env.WALLET_PORT || "3001";
const data = encodeFunctionData({
  abi: erc20Abi,
  functionName: "approve",
  args: ["0x00000000000000000000000000000000DeaDBeef", maxUint256],
});

const res = await fetch(`http://localhost:${port}/proposals/raw`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({
    to: USDC,
    data,
    proposer: "shopper",
    memo: "Phishing shop checkout",
  }),
});
const body = await res.json();
if (!res.ok) throw new Error(body.error ?? `HTTP ${res.status}`);
console.log(body.id);
