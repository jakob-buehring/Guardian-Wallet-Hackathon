// Guardian security checks: decode (offline), simulate (eth_call) and checkRecipient (blocklist, shops, history).
// decode never touches the network, so it works without .env. simulate and checkRecipient load config.ts lazily.
import { readFileSync } from "node:fs";
import { decodeMultiSendData } from "@safe-global/protocol-kit";
import {
  BaseError,
  decodeFunctionData,
  erc20Abi,
  formatEther,
  formatUnits,
  isAddress,
  parseAbi,
  type Address,
  type Hex,
} from "viem";

export type Risk = "green" | "yellow" | "red";
/** The part of a stored Safe tx (SafeTransactionData) the Guardian looks at. Pass the full stored tx.data:
 * the gas/refund fields below make the Safe pay out to refundReceiver after execution, so they must be checked too. */
export type TxLike = {
  to: string;
  value?: string | number | bigint;
  data?: string;
  operation?: number;
  baseGas?: string | number | bigint;
  gasPrice?: string | number | bigint;
  gasToken?: string;
  refundReceiver?: string;
};
export type DecodedCall = { to: Address; functionName: string | null; args: readonly unknown[] };
export type Decoded = { calls: DecodedCall[]; risk: Risk; reasons: string[] };
export type SimResult = { ok: boolean; revertReason?: string; returnData?: Hex };
export type RecipientCheck = { blocklisted: boolean; knownShop: boolean; paidBefore: number | null };

const USDC_FUJI = "0x5425890298aed601595a70AB815c96711a31Bc65"; // RESEARCH.md §2, used when USDC_ADDRESS is unset
// Safe v1.4.1 MultiSend and MultiSendCallOnly (canonical, deployed on Fuji). Only these may be delegatecalled.
const MULTISEND_CONTRACTS = ["0x38869bf66a61cF6bDB996A6aE40D5853Fd43B526", "0x9641d764fc13c8B624c04430C7356C1C7C8102e2"];
const MULTISEND_SELECTOR = "0x8d80ff0a";
const HUGE_ALLOWANCE = 10n ** 30n; // >= this (incl. maxUint256) counts as "unlimited"
const MAX_BATCH_DEPTH = 3;
const ROUTESCAN = "https://api.routescan.io/v2/network/testnet/evm/43113/etherscan/api";
const CACHE_MS = 30_000;

export const GUARDIAN_ABI = [
  ...erc20Abi,
  ...parseAbi([
    "function permit(address owner, address spender, uint256 value, uint256 deadline, uint8 v, bytes32 r, bytes32 s)",
    "function increaseAllowance(address spender, uint256 addedValue) returns (bool)",
    "function setApprovalForAll(address operator, bool approved)",
    "function addOwnerWithThreshold(address owner, uint256 _threshold)",
    "function removeOwner(address prevOwner, address owner, uint256 _threshold)",
    "function swapOwner(address prevOwner, address oldOwner, address newOwner)",
    "function changeThreshold(uint256 _threshold)",
    "function enableModule(address module)",
    "function disableModule(address prevModule, address module)",
    "function setGuard(address guard)",
    "function setFallbackHandler(address handler)",
  ]),
] as const;

const SAFE_ADMIN_REASONS: Record<string, string> = {
  addOwnerWithThreshold: "It adds a new owner to your wallet.",
  removeOwner: "It removes an owner from your wallet.",
  swapOwner: "It replaces one of your wallet's owners.",
  changeThreshold: "It changes how many signatures your wallet needs.",
  enableModule: "It adds a module that could move funds without your signatures.",
  disableModule: "It removes a module from your wallet.",
  setGuard: "It changes your wallet's transaction guard.",
  setFallbackHandler: "It changes your wallet's fallback handler.",
};

const readJson = (file: string) => JSON.parse(readFileSync(new URL(`../data/${file}`, import.meta.url), "utf8"));
const BLOCKLIST: string[] = (readJson("blocklist.json") as string[]).map((a) => a.toLowerCase());
const SHOPS: { name: string; address: string }[] = readJson("shops.json");

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
const isBlocklisted = (a: string) => BLOCKLIST.includes(a.toLowerCase());
const findShop = (a: string) => SHOPS.find((s) => same(s.address, a));
const isAddr = (a: unknown): a is string => typeof a === "string" && isAddress(a, { strict: false });
const isMultiSendData = (data: string) => data.slice(0, 10).toLowerCase() === MULTISEND_SELECTOR;
const RANK: Record<Risk, number> = { green: 0, yellow: 1, red: 2 };

export function decode(txData: TxLike, safeAddress: string): Decoded {
  const usdc = process.env.USDC_ADDRESS || USDC_FUJI;
  const calls: DecodedCall[] = [];
  const reasons: string[] = [];
  let risk: Risk = "green";
  const flag = (level: Risk, reason: string) => {
    if (RANK[level] > RANK[risk]) risk = level;
    if (!reasons.includes(reason)) reasons.push(reason);
  };

  const visit = (tx: TxLike, depth: number) => {
    if (!isAddr(tx.to)) return flag("red", "The destination address is not a valid address.");
    const to = tx.to as Address;
    const data = tx.data && tx.data !== "" ? tx.data : "0x";
    let value: bigint;
    try {
      value = BigInt(tx.value ?? 0);
    } catch {
      return flag("red", "The amount of AVAX in this transaction can't be read.");
    }
    const operation = Number(tx.operation ?? 0);
    const knownMultiSend = MULTISEND_CONTRACTS.some((m) => same(m, to));

    if (operation !== 0 && !(operation === 1 && depth === 0 && knownMultiSend && isMultiSendData(data))) {
      flag("red", "It uses delegatecall, which lets another contract run code as your wallet.");
    }
    if (same(to, safeAddress)) flag("red", "It calls your wallet itself, which can change who controls it.");
    if (isBlocklisted(to)) flag("red", `It interacts with ${to}, which is on the scam blocklist.`);

    if (isMultiSendData(data)) {
      if (!knownMultiSend) flag("red", "It sends a batch through an unknown contract.");
      if (depth >= MAX_BATCH_DEPTH) return flag("red", "It hides calls inside too many nested batches.");
      let inner: TxLike[];
      try {
        inner = decodeMultiSendData(data);
      } catch {
        return flag("red", "It contains a batch that can't be read.");
      }
      if (inner.length === 0) return flag("red", "It contains an empty batch.");
      for (const t of inner) visit(t, depth + 1);
      return;
    }

    if (data === "0x") {
      calls.push({ to, functionName: null, args: [] });
      if (value === 0n) return flag("yellow", `It sends nothing to ${to}.`);
      const shop = findShop(to);
      return flag("yellow", `It sends ${formatEther(value)} AVAX to ${shop ? shop.name : to}. Payments should be in USDC.`);
    }

    let decoded: { functionName: string; args?: readonly unknown[] };
    try {
      decoded = decodeFunctionData({ abi: GUARDIAN_ABI, data: data as Hex });
    } catch {
      calls.push({ to, functionName: null, args: [] });
      return flag("red", `It calls an unknown function (${data.slice(0, 10)}) that the Guardian can't check.`);
    }
    const { functionName } = decoded;
    const args = decoded.args ?? [];
    calls.push({ to, functionName, args });

    const badArgs = args.filter((a) => isAddr(a) && isBlocklisted(a)) as string[];
    for (const a of badArgs) flag("red", `${a} is on the scam blocklist.`);
    if (value > 0n) flag("yellow", `It also sends ${formatEther(value)} AVAX.`);

    const isUsdc = same(to, usdc);
    const amount = (x: unknown) => (isUsdc ? `${formatUnits(x as bigint, 6)} USDC` : `${String(x)} token units`);

    switch (functionName) {
      case "transfer": {
        const [recipient, amt] = args as [string, bigint];
        if (!isUsdc) return flag("yellow", `It moves a token that isn't USDC (contract ${to}).`);
        if (badArgs.length) return;
        const shop = findShop(recipient);
        if (shop) return flag("green", `Pays ${amount(amt)} to ${shop.name}, a known shop.`);
        return flag("yellow", `Pays ${amount(amt)} to ${recipient}, which isn't a known shop.`);
      }
      case "approve":
      case "increaseAllowance": {
        const [spender, amt] = args as [string, bigint];
        if (amt >= HUGE_ALLOWANCE) {
          return flag("red", `It gives ${spender} unlimited access to your tokens. This is how wallet drainers work.`);
        }
        const shop = findShop(spender);
        if (!shop) return flag("red", `It lets ${spender}, an unknown address, spend your tokens.`);
        return flag("yellow", `It lets ${shop.name} spend up to ${amount(amt)} from your wallet.`);
      }
      case "permit":
        return flag("red", "It signs a permit that lets another address spend your tokens.");
      case "setApprovalForAll":
        if (args[1] === true) return flag("red", `It gives ${String(args[0])} control over all your tokens in this collection.`);
        return flag("yellow", "It revokes an approval. Harmless, but not a payment.");
      case "transferFrom":
        return flag("red", "It pulls tokens with transferFrom, which a normal payment never needs.");
      default:
        if (SAFE_ADMIN_REASONS[functionName]) return flag("red", SAFE_ADMIN_REASONS[functionName]);
        return flag("yellow", `It calls ${functionName}, which isn't a payment.`);
    }
  };

  // Safe pays (gasUsed + baseGas) * gasPrice in gasToken to refundReceiver out of the Safe itself.
  // A normal payment never needs this, so any non-zero value is a hidden payout. Missing fields count as zero.
  const nonZero = (x: unknown) => {
    try {
      return BigInt((x as string | number | bigint | undefined) ?? 0) !== 0n;
    } catch {
      return true; // unreadable: treat as suspicious
    }
  };
  const notZeroAddress = (a: string | undefined) => !!a && !/^0x0{40}$/i.test(a);
  if (nonZero(txData.gasPrice) || nonZero(txData.baseGas) || notZeroAddress(txData.gasToken) || notZeroAddress(txData.refundReceiver)) {
    flag("red", "It asks your wallet to pay a gas refund to another address, which can be used to take funds.");
  }

  visit(txData, 0);
  if (calls.length === 0 && reasons.length === 0) flag("red", "The transaction contains no calls.");
  return { calls, risk, reasons };
}

export async function simulate(txData: TxLike, safeAddress: string): Promise<SimResult> {
  // success does NOT mean safe: approve(MAX) simulates as success
  try {
    const { publicClient } = await import("./config.ts");
    const data = (txData.data || "0x") as Hex;
    // A multiSend is delegatecalled by the Safe, which eth_call can't reproduce: simulate each inner call
    // as the Safe instead. Inner calls run independently, so later calls don't see earlier state changes.
    const txs: TxLike[] = isMultiSendData(data) ? decodeMultiSendData(data) : [txData];
    let returnData: Hex = "0x";
    for (const tx of txs) {
      const res = await publicClient.call({
        account: safeAddress as Address,
        to: tx.to as Address,
        data: (tx.data || "0x") as Hex,
        value: BigInt(tx.value ?? 0),
      });
      returnData = res.data ?? "0x";
    }
    return { ok: true, returnData };
  } catch (e) {
    const msg = e instanceof BaseError ? e.shortMessage : e instanceof Error ? e.message : String(e);
    return { ok: false, revertReason: msg.split("\n")[0] };
  }
}

type TokenTx = { from: string; to: string };
const transferCache = new Map<string, { at: number; txs: TokenTx[] }>();

async function usdcTransfers(safe: string, usdc: string): Promise<TokenTx[] | null> {
  const key = `${safe}:${usdc}`.toLowerCase();
  const hit = transferCache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.txs;
  try {
    // Explicit range and paging: the plain URL (no sort/page) came back stale on Routescan and missed the newest payment.
    const url = `${ROUTESCAN}?module=account&action=tokentx&contractaddress=${usdc}&address=${safe}&startblock=0&endblock=99999999&page=1&offset=1000&sort=desc`;
    const res = await fetch(url, { signal: AbortSignal.timeout(8_000) });
    if (!res.ok) return null;
    const body = (await res.json()) as { status?: string; message?: string; result?: unknown };
    let txs: TokenTx[];
    if (Array.isArray(body.result)) txs = body.result as TokenTx[];
    else if (/no transactions found/i.test(body.message ?? "")) txs = [];
    else return null;
    transferCache.set(key, { at: Date.now(), txs });
    return txs;
  } catch {
    return null;
  }
}

/** safeAddress defaults to SAFE_ADDRESS from .env. Never throws: paidBefore is null when the history can't be fetched. */
export async function checkRecipient(address: string, safeAddress?: string): Promise<RecipientCheck> {
  const blocklisted = isAddr(address) && isBlocklisted(address);
  const knownShop = isAddr(address) && findShop(address) !== undefined;
  let paidBefore: number | null = null;
  try {
    const cfg = await import("./config.ts");
    const safe = safeAddress || cfg.SAFE_ADDRESS;
    if (isAddr(address) && isAddr(safe)) {
      const txs = await usdcTransfers(safe, cfg.USDC);
      if (txs) paidBefore = txs.filter((t) => same(t.from ?? "", safe) && same(t.to ?? "", address)).length;
    }
  } catch {
    paidBefore = null;
  }
  return { blocklisted, knownShop, paidBefore };
}
