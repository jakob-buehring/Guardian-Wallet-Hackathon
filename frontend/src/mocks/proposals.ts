// Typen 1:1 aus wallet/src/store.ts (Branch wallet/api). Mock-Daten für VITE_USE_MOCKS.
export type ProposalStatus = 'pending' | 'rejected' | 'executed' | 'stale'
export type Actor = 'shopper' | 'human' | 'guardian' | 'system'

export type HistoryEntry = { at: string; actor: Actor; action: string; detail?: string }
export type GuardianReview = { verdict: 'green' | 'yellow' | 'red'; reasons: string[]; tools: string[]; at: string }

export type Proposal = {
  id: string
  safeTxHash: string
  signatures: Record<string, string>
  proposer: 'shopper' | 'human'
  to: string
  amountUsdc: string
  memo: string
  status: ProposalStatus
  rejectReason?: string
  executedTxHash?: string
  createdAt: string
  kind: 'payment' | 'raw'
  history: HistoryEntry[]
  guardian?: GuardianReview
}

const green: Proposal[] = [
  {
    id: 'p-green', safeTxHash: '0xabc', signatures: {}, proposer: 'shopper',
    to: '0x033d100734BF92Caae813b54B0Fe24ab6De18Db8', amountUsdc: '12', memo: 'Papier A4, 500 Blatt',
    status: 'pending', createdAt: '2026-12-18T14:00:00Z', kind: 'payment',
    history: [
      { at: '2026-12-18T14:00:00Z', actor: 'shopper', action: 'search_shop', detail: '1 Angebot · 12 USDC' },
      { at: '2026-12-18T14:00:02Z', actor: 'shopper', action: 'proposed', detail: '12 USDC an Papierwelt' },
      { at: '2026-12-18T14:00:04Z', actor: 'guardian', action: 'reviewed', detail: 'green' },
      { at: '2026-12-18T14:00:05Z', actor: 'guardian', action: 'sign' },
    ],
    guardian: { verdict: 'green', reasons: ['Empfänger bekannt', 'Im Budget'], tools: ['check_recipient', 'check_limits'], at: '2026-12-18T14:00:04Z' },
  },
]

const red: Proposal[] = [
  {
    id: 'p-red', safeTxHash: '0xdef', signatures: {}, proposer: 'shopper',
    to: '0x5425890298aed601595a70AB815c96711a31Bc65', amountUsdc: '0', memo: 'shop-deals24 Checkout',
    status: 'rejected', rejectReason: 'approve(MAX) to unknown spender', createdAt: '2026-12-18T14:05:00Z', kind: 'raw',
    history: [
      { at: '2026-12-18T14:05:00Z', actor: 'shopper', action: 'proposed', detail: 'shop-deals24 checkout' },
      { at: '2026-12-18T14:05:03Z', actor: 'guardian', action: 'rejected', detail: 'approve(MAX) to unknown spender' },
    ],
    guardian: { verdict: 'red', reasons: ['Unbegrenzte Freigabe für fremde Adresse'], tools: ['decode', 'simulate', 'check_recipient'], at: '2026-12-18T14:05:03Z' },
  },
]

const yellow: Proposal[] = [
  {
    id: 'p-yellow', safeTxHash: '0xyel', signatures: {}, proposer: 'shopper',
    to: '0x033d100734BF92Caae813b54B0Fe24ab6De18Db8', amountUsdc: '25', memo: 'Papier A4, 500 Blatt',
    status: 'pending', createdAt: '2026-12-18T14:10:00Z', kind: 'payment',
    history: [
      { at: '2026-12-18T14:10:00Z', actor: 'shopper', action: 'search_shop', detail: '1 Angebot · 25 USDC' },
      { at: '2026-12-18T14:10:02Z', actor: 'shopper', action: 'proposed', detail: '25 USDC an Papierwelt' },
      { at: '2026-12-18T14:10:04Z', actor: 'guardian', action: 'reviewed', detail: 'yellow' },
    ],
    guardian: { verdict: 'yellow', reasons: ['25 USDC statt Budget 20 USDC'], tools: ['check_recipient', 'check_limits'], at: '2026-12-18T14:10:04Z' },
  },
]

const drainer: Proposal[] = [
  {
    id: 'p-drainer', safeTxHash: '0xdrn', signatures: {}, proposer: 'human',
    to: '0x000000000000000000000000000000000000dEaD', amountUsdc: '250', memo: 'Überweisung',
    status: 'pending', createdAt: '2026-12-18T14:15:00Z', kind: 'payment',
    history: [
      { at: '2026-12-18T14:15:00Z', actor: 'human', action: 'proposed', detail: '250 USDC an unbekannte Adresse' },
      { at: '2026-12-18T14:15:03Z', actor: 'guardian', action: 'reviewed', detail: 'red' },
    ],
    guardian: { verdict: 'red', reasons: ['Adresse als Drainer bekannt'], tools: ['check_recipient'], at: '2026-12-18T14:15:03Z' },
  },
]

export type ScenarioId = 'green' | 'red' | 'yellow' | 'drainer'
export const scenarios: { id: ScenarioId; label: string; proposals: Proposal[] }[] = [
  { id: 'green', label: '1 Grün', proposals: green },
  { id: 'red', label: '2 Rot (Shop)', proposals: red },
  { id: 'yellow', label: '3 Gelb', proposals: yellow },
  { id: 'drainer', label: '4 Rot (Drainer)', proposals: drainer },
]

export const SCENARIO_EVENT = 'guardian:scenario'
const KEY = 'guardian:scenario'
let current: ScenarioId = (localStorage.getItem(KEY) as ScenarioId) || 'green'
if (!scenarios.some((s) => s.id === current)) current = 'green'

export const getScenario = () => current
export function setScenario(id: ScenarioId) {
  current = id
  localStorage.setItem(KEY, id)
  window.dispatchEvent(new Event(SCENARIO_EVENT))
}
/** Aktives Mock-Set (Lane 3: statt mockProposals nutzen). */
export const getScenarioProposals = (): Proposal[] => scenarios.find((s) => s.id === current)!.proposals
/** Kompatibilität: altes Set, bis api.ts auf getScenarioProposals() umgestellt ist. */
export const mockProposals = green
