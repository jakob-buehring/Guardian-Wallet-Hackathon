import Safe, { EthSafeSignature } from "@safe-global/protocol-kit";
import type { SafeTransactionData } from "@safe-global/types-kit";
import { encodeFunctionData, erc20Abi, parseUnits, type Hex } from "viem";
import { ADDR, KEYS, publicClient, RPC_URL, SAFE_ADDRESS, snowtraceTx, USDC } from "./config.ts";
import { addEvent } from "./events.ts";
import { getProposal, saveProposal, updateProposal, type Proposal, type StoredSafeTxData } from "./store.ts";

function stringifyTxData(data: SafeTransactionData): StoredSafeTxData {
  return {
    to: data.to,
    value: String(data.value),
    data: data.data,
    operation: String(data.operation),
    safeTxGas: String(data.safeTxGas),
    baseGas: String(data.baseGas),
    gasPrice: String(data.gasPrice),
    gasToken: data.gasToken,
    refundReceiver: data.refundReceiver,
    nonce: String(data.nonce),
  };
}

async function rebuild(sdk: Awaited<ReturnType<typeof Safe.init>>, txData: StoredSafeTxData) {
  const { to, value, data, operation, ...options } = txData;
  return sdk.createTransaction({
    transactions: [{ to, value, data, operation: Number(operation) }],
    options,
  });
}

function signatureOf(signatures: Record<string, string>, owner: string): string | undefined {
  const hit = Object.entries(signatures).find(([addr]) => addr.toLowerCase() === owner.toLowerCase());
  return hit?.[1];
}

export async function getSafe(key: Hex) {
  if (!SAFE_ADDRESS) throw new Error("SAFE_ADDRESS is empty. Deploy the Safe and set SAFE_ADDRESS in .env");
  return Safe.init({ provider: RPC_URL, signer: key, safeAddress: SAFE_ADDRESS });
}

export async function proposePayment({
  to,
  amountUsdc,
  memo,
  proposer,
  orderId,
}: {
  to: string;
  amountUsdc: string;
  memo: string;
  proposer: "shopper" | "human";
  orderId?: string;
}): Promise<{ id: string; safeTxHash: string }> {
  const sdk = await getSafe(KEYS[proposer]);
  const data = encodeFunctionData({
    abi: erc20Abi,
    functionName: "transfer",
    args: [to as `0x${string}`, parseUnits(amountUsdc, 6)],
  });
  const tx = await sdk.createTransaction({ transactions: [{ to: USDC, value: "0", data }] });
  const safeTxHash = await sdk.getTransactionHash(tx);
  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  saveProposal({
    id,
    safeTxHash,
    txData: stringifyTxData(tx.data),
    signatures: {},
    proposer,
    to,
    amountUsdc,
    memo,
    status: "pending",
    createdAt,
    kind: "payment",
    ...(orderId ? { orderId } : {}),
    history: [{ at: createdAt, actor: proposer, action: "propose", detail: `${amountUsdc} USDC to ${to}` }],
  });
  addEvent({ agent: proposer, type: "wallet", text: `Proposed ${amountUsdc} USDC to ${to.slice(0, 10)}...: ${memo}`, data: { id } });
  return { id, safeTxHash };
}

export async function proposeRaw({
  to,
  data,
  value = "0",
  memo,
  proposer,
}: {
  to: string;
  data: string;
  value?: string;
  memo: string;
  proposer: "shopper" | "human";
}): Promise<{ id: string; safeTxHash: string }> {
  const sdk = await getSafe(KEYS[proposer]);
  const tx = await sdk.createTransaction({ transactions: [{ to, value, data }] });
  const safeTxHash = await sdk.getTransactionHash(tx);
  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  saveProposal({
    id,
    safeTxHash,
    txData: stringifyTxData(tx.data),
    signatures: {},
    proposer,
    to,
    amountUsdc: "0",
    memo,
    status: "pending",
    createdAt,
    kind: "raw",
    history: [{ at: createdAt, actor: proposer, action: "proposeRaw", detail: memo }],
  });
  addEvent({ agent: proposer, type: "wallet", text: `Proposed raw call to ${to.slice(0, 10)}...: ${memo}`, data: { id } });
  return { id, safeTxHash };
}

export async function addSignature(id: string, role: "human" | "guardian"): Promise<void> {
  const proposal = getProposal(id);
  if (proposal.status !== "pending") throw new Error(`Proposal ${id} is ${proposal.status}`);
  const sdk = await getSafe(KEYS[role]);
  const tx = await rebuild(sdk, proposal.txData);
  const hash = await sdk.getTransactionHash(tx);
  if (hash !== proposal.safeTxHash) {
    throw new Error(`Rebuilt safeTxHash ${hash} differs from stored ${proposal.safeTxHash}`);
  }
  const signed = await sdk.signTransaction(tx);
  const sig = signed.getSignature(ADDR[role]);
  if (!sig) throw new Error(`No signature from ${role}`);
  updateProposal(id, (p) => {
    if (p.status !== "pending") throw new Error(`Proposal ${id} is ${p.status}`);
    p.signatures[sig.signer] = sig.data;
    p.history.push({ at: new Date().toISOString(), actor: role, action: "sign" });
  });
  addEvent({ agent: role, type: "wallet", text: `${role} signed proposal ${id.slice(0, 8)}`, data: { id } });
}

export function reject(id: string, reason: string, actor: "guardian" | "human" = "guardian"): void {
  updateProposal(id, (p) => {
    if (p.status !== "pending") throw new Error(`Proposal ${id} is ${p.status}`);
    p.status = "rejected";
    p.rejectReason = reason;
    p.history.push({ at: new Date().toISOString(), actor, action: "reject", detail: reason });
  });
  addEvent({ agent: actor, type: "wallet", text: `Proposal ${id.slice(0, 8)} rejected: ${reason}`, data: { id } });
}

export async function execute(id: string): Promise<string> {
  const proposal = getProposal(id);
  if (proposal.status !== "pending") throw new Error(`Proposal ${id} is ${proposal.status}`);
  const humanSig = signatureOf(proposal.signatures, ADDR.human);
  const guardianSig = signatureOf(proposal.signatures, ADDR.guardian);
  if (!humanSig || !guardianSig) throw new Error("Need signatures from both Human and Guardian");

  const sdk = await getSafe(KEYS.guardian);
  const nonce = await sdk.getNonce();
  if (String(proposal.txData.nonce) !== String(nonce)) {
    updateProposal(id, (p) => {
      p.status = "stale";
      p.history.push({
        at: new Date().toISOString(),
        actor: "system",
        action: "stale",
        detail: `nonce ${p.txData.nonce} != ${nonce}`,
      });
    });
    throw new Error(`Proposal nonce ${proposal.txData.nonce} is stale; Safe nonce is ${nonce}`);
  }

  const tx = await rebuild(sdk, proposal.txData);
  const hash = await sdk.getTransactionHash(tx);
  if (hash !== proposal.safeTxHash) {
    throw new Error(`Rebuilt safeTxHash ${hash} differs from stored ${proposal.safeTxHash}`);
  }
  for (const [signer, data] of Object.entries(proposal.signatures)) {
    tx.addSignature(new EthSafeSignature(signer, data));
  }

  const result = await sdk.executeTransaction(tx);
  const receipt = await publicClient.waitForTransactionReceipt({ hash: result.hash as Hex });
  if (receipt.status !== "success") throw new Error(`Execute failed: ${snowtraceTx(result.hash)}`);

  updateProposal(id, (p) => {
    p.status = "executed";
    p.executedTxHash = result.hash;
    p.history.push({ at: new Date().toISOString(), actor: "system", action: "execute", detail: result.hash });
  });
  addEvent({ agent: "system", type: "wallet", text: `Proposal ${id.slice(0, 8)} executed on Fuji`, data: { id, txUrl: snowtraceTx(result.hash) } });
  return snowtraceTx(result.hash);
}
