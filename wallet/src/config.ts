import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import { createPublicClient, http, type Address, type Hex } from "viem";
import { privateKeyToAddress } from "viem/accounts";
import { avalancheFuji } from "viem/chains";

// config.ts lives in wallet/src, so repo-root .env is two levels up.
dotenv.config({ path: resolve(dirname(fileURLToPath(import.meta.url)), "../../.env") });

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing ${name} in repo-root .env`);
  return value;
}

function requireKey(name: string): Hex {
  const value = requireEnv(name);
  if (!value.startsWith("0x")) throw new Error(`${name} must be a 0x-prefixed hex private key`);
  return value as Hex;
}

export const RPC_URL = requireEnv("AVAX_RPC_URL");
export const USDC = requireEnv("USDC_ADDRESS") as Address;
export const CHAIN_ID = 43113;
export const KEYS = {
  human: requireKey("HUMAN_PRIVATE_KEY"),
  guardian: requireKey("GUARDIAN_PRIVATE_KEY"),
  shopper: requireKey("SHOPPER_PRIVATE_KEY"),
};
export const ADDR = {
  human: privateKeyToAddress(KEYS.human),
  guardian: privateKeyToAddress(KEYS.guardian),
  shopper: privateKeyToAddress(KEYS.shopper),
};
export const SAFE_ADDRESS = process.env.SAFE_ADDRESS ?? "";
// Optional: the demo gift card store's own test key. With it, the store sends every gift card payment
// back to the Safe, so the scarce faucet USDC goes round in a loop. Without it, payments simply stay at the store.
export const STORE_KEY = process.env.STORE_PRIVATE_KEY?.startsWith("0x") ? (process.env.STORE_PRIVATE_KEY as Hex) : undefined;
export const STORE_ADDR = STORE_KEY ? privateKeyToAddress(STORE_KEY) : undefined;
export const publicClient = createPublicClient({ chain: avalancheFuji, transport: http(RPC_URL) });
export const PREDICTED_SAFE = {
  safeAccountConfig: { owners: [ADDR.human, ADDR.guardian], threshold: 2 },
  safeDeploymentConfig: { saltNonce: "1" },
};
export const snowtraceTx = (hash: string) => `https://testnet.snowtrace.io/tx/${hash}`;
