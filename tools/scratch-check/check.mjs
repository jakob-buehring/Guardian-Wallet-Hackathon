// Fuji readiness check: chain, Safe contracts, USDC, balances. Run from repo root: node tools/scratch-check/check.mjs
import "dotenv/config";
import { createPublicClient, http, formatEther, formatUnits, erc20Abi } from "viem";
import { avalancheFuji } from "viem/chains";
import { privateKeyToAddress } from "viem/accounts";
import * as dep from "@safe-global/safe-deployments";

const client = createPublicClient({ chain: avalancheFuji, transport: http(process.env.AVAX_RPC_URL) });
console.log("Fuji chainId:", await client.getChainId(), "block:", await client.getBlockNumber());

for (const version of ["1.4.1", "1.3.0"]) {
  const getters = {
    SafeL2: dep.getSafeL2SingletonDeployment,
    ProxyFactory: dep.getProxyFactoryDeployment,
    FallbackHandler: dep.getCompatibilityFallbackHandlerDeployment,
    MultiSendCallOnly: dep.getMultiSendCallOnlyDeployment,
  };
  console.log(`\nSafe v${version}:`);
  for (const [name, get] of Object.entries(getters)) {
    const d = get({ version, network: "43113" }) ?? get({ version }); // fall back to canonical address
    const addr = d?.networkAddresses?.["43113"] ?? d?.defaultAddress;
    const addrs = Array.isArray(addr) ? addr : [addr];
    for (const a of addrs) {
      const code = a ? await client.getCode({ address: a }) : undefined;
      console.log(`  ${name.padEnd(18)} ${a} ${code && code !== "0x" ? "DEPLOYED" : "missing"}`);
    }
  }
}

const usdc = process.env.USDC_ADDRESS;
try {
  const [sym, dec] = await Promise.all([
    client.readContract({ address: usdc, abi: erc20Abi, functionName: "symbol" }),
    client.readContract({ address: usdc, abi: erc20Abi, functionName: "decimals" }),
  ]);
  console.log(`\nUSDC ${usdc}: ${sym}, ${dec} decimals`);
  globalThis.usdcDec = dec;
} catch (e) {
  console.log(`\nUSDC ${usdc}: not a readable ERC-20 (${e.shortMessage ?? e.message})`);
}

console.log("\nBalances:");
for (const r of ["HUMAN", "SHOPPER", "GUARDIAN"]) {
  const k = process.env[`${r}_PRIVATE_KEY`];
  if (!k) { console.log(`  ${r}: no key in .env`); continue; }
  const a = privateKeyToAddress(k);
  const avax = formatEther(await client.getBalance({ address: a }));
  let u = "?";
  if (globalThis.usdcDec !== undefined)
    u = formatUnits(await client.readContract({ address: usdc, abi: erc20Abi, functionName: "balanceOf", args: [a] }), globalThis.usdcDec);
  console.log(`  ${r.padEnd(9)} ${a}  ${avax} AVAX  ${u} USDC`);
}
