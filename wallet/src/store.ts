import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export type ProposalStatus = "pending" | "rejected" | "executed" | "stale";

export type StoredSafeTxData = {
  to: string;
  value: string;
  data: string;
  operation: string;
  safeTxGas: string;
  baseGas: string;
  gasPrice: string;
  gasToken: string;
  refundReceiver: string;
  nonce: string;
};

export type HistoryEntry = {
  at: string;
  actor: "shopper" | "human" | "guardian" | "system";
  action: string;
  detail?: string;
};

export type GuardianReview = {
  verdict: "green" | "yellow" | "red";
  reasons: string[];
  tools: string[];
  at: string;
};

export type Proposal = {
  id: string;
  safeTxHash: string;
  txData: StoredSafeTxData;
  signatures: Record<string, string>;
  proposer: "shopper" | "human";
  to: string;
  amountUsdc: string;
  memo: string;
  status: ProposalStatus;
  rejectReason?: string;
  executedTxHash?: string;
  createdAt: string;
  kind: "payment" | "raw";
  history: HistoryEntry[];
  guardian?: GuardianReview;
  orderId?: string; // gift card order this payment pays for (src/giftcards.ts)
};

function normalize(proposal: Proposal): Proposal {
  return {
    ...proposal,
    kind: proposal.kind ?? "payment",
    history: proposal.history ?? [],
  };
}

const DEFAULT_STORE_PATH = resolve(dirname(fileURLToPath(import.meta.url)), "../data/proposals.json");

function storePath() {
  return process.env.WALLET_DATA_FILE || DEFAULT_STORE_PATH;
}

function ensureStore() {
  const path = storePath();
  mkdirSync(dirname(path), { recursive: true });
  if (!existsSync(path)) writeFileSync(path, "[]\n");
}

function readAll(): Proposal[] {
  ensureStore();
  const raw = readFileSync(storePath(), "utf8").trim();
  return raw ? (JSON.parse(raw) as Proposal[]).map(normalize) : [];
}

function writeAll(proposals: Proposal[]) {
  ensureStore();
  writeFileSync(storePath(), JSON.stringify(proposals, null, 2) + "\n");
}

export function listProposals(): Proposal[] {
  return readAll();
}

export function getProposal(id: string): Proposal {
  const found = readAll().find((p) => p.id === id);
  if (!found) throw new Error(`Proposal ${id} not found`);
  return found;
}

// Read-modify-write in one synchronous step, so parallel API calls cannot overwrite each other's changes.
// Throwing inside `change` leaves the file untouched.
export function updateProposal(id: string, change: (p: Proposal) => void): Proposal {
  const proposals = readAll();
  const found = proposals.find((p) => p.id === id);
  if (!found) throw new Error(`Proposal ${id} not found`);
  change(found);
  writeAll(proposals);
  return found;
}

// Called once per new proposal, right after it is saved (server.ts starts the Guardian here). Not for updates.
const createdListeners: ((proposal: Proposal) => void)[] = [];
export function onProposalCreated(listener: (proposal: Proposal) => void): void {
  createdListeners.push(listener);
}

export function saveProposal(proposal: Proposal): void {
  const proposals = readAll();
  const i = proposals.findIndex((p) => p.id === proposal.id);
  if (i === -1) proposals.push(proposal);
  else proposals[i] = proposal;
  writeAll(proposals);
  if (i === -1) for (const listener of createdListeners) listener(proposal);
}
