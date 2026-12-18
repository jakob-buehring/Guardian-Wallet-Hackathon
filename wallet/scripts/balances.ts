import Safe from "@safe-global/protocol-kit";
import { erc20Abi, formatEther, formatUnits } from "viem";
import { ADDR, KEYS, PREDICTED_SAFE, publicClient, RPC_URL, USDC } from "../src/config.ts";

const safe = await Safe.init({ provider: RPC_URL, signer: KEYS.shopper, predictedSafe: PREDICTED_SAFE });
const safeAddress = await safe.getAddress();

for (const [name, address] of Object.entries(ADDR)) {
  const wei = await publicClient.getBalance({ address });
  console.log(`${name} ${address} AVAX: ${formatEther(wei)}`);
}

const safeAvax = await publicClient.getBalance({ address: safeAddress });
const deployed = await safe.isSafeDeployed();
const usdc = await publicClient.readContract({
  address: USDC,
  abi: erc20Abi,
  functionName: "balanceOf",
  args: [safeAddress],
});

console.log(`predicted Safe: ${safeAddress}`);
console.log(`Safe AVAX: ${formatEther(safeAvax)}`);
console.log(`deployed: ${deployed}`);
console.log(`Safe USDC: ${formatUnits(usdc, 6)}`);
