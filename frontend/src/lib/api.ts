import { getScenarioProposals, type Proposal } from '@/mocks/proposals'

export type SafeInfo = { address: string; owners: string[]; threshold: number; nonce: number; usdcBalance: string }

const WALLET_API = import.meta.env.VITE_WALLET_API ?? 'http://localhost:3001'
// `vite --mode live` (npm run dev:live) turns mocks off on every OS; VITE_USE_MOCKS still wins if set.
export const USE_MOCKS = (import.meta.env.VITE_USE_MOCKS ?? (import.meta.env.MODE === 'live' ? 'false' : 'true')) === 'true'

const mockSafe: SafeInfo = {
  address: '0x8F9EB3a1CFC2998768559225a113eF2950dD1565',
  owners: ['0xB30EF394358a1EBE70C37281Bd5cb27b001927b8', '0x63Dc7930667294b623BD6ab02BdEB94CF64De643'],
  threshold: 2,
  nonce: 1,
  usdcBalance: '19',
}

export type AgentEvent = {
  index: number
  at: string
  agent: 'shopper' | 'guardian' | 'human' | 'system'
  type: 'thought' | 'tool_call' | 'tool_result' | 'verdict' | 'wallet'
  text: string
  data?: unknown
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${WALLET_API}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
  })
  const body = await res.json().catch(() => null)
  if (!res.ok) throw new Error(body?.error ?? `HTTP ${res.status}`)
  return body as T
}

function mockGuardianApprove(id: string): Proposal {
  const p = getScenarioProposals().find((x) => x.id === id)!
  if (!p.history.some((h) => h.actor === 'guardian' && h.action === 'sign'))
    p.history.push({ at: new Date().toISOString(), actor: 'guardian', action: 'sign' })
  return p
}

export const api = {
  getSafe: () => (USE_MOCKS ? Promise.resolve(mockSafe) : call<SafeInfo>('/safe')),
  getProposals: () => (USE_MOCKS ? Promise.resolve(getScenarioProposals()) : call<Proposal[]>('/proposals')),
  getProposal: (id: string) =>
    USE_MOCKS
      ? Promise.resolve(getScenarioProposals().find((p) => p.id === id)!)
      : call<Proposal>(`/proposals/${id}`),
  propose: (to: string, amountUsdc: string, memo: string) =>
    call<{ id: string; safeTxHash: string }>('/proposals', {
      method: 'POST',
      body: JSON.stringify({ to, amountUsdc, memo, proposer: 'human' }),
    }),
  proposeRaw: (to: string, data: string, memo: string, proposer: 'shopper' | 'human' = 'human') =>
    call<{ id: string; safeTxHash: string }>('/proposals/raw', {
      method: 'POST',
      body: JSON.stringify({ to, data, memo, proposer }),
    }),
  getEvents: (since?: number) =>
    USE_MOCKS ? Promise.resolve([] as AgentEvent[]) : call<AgentEvent[]>(`/events${since === undefined ? '' : `?since=${since}`}`),
  startShopper: (task: string) =>
    call<{ started: boolean }>('/agents/shopper', { method: 'POST', body: JSON.stringify({ task }) }),
  signAsHuman: (id: string) => call<Proposal>(`/proposals/${id}/sign`, { method: 'POST', body: JSON.stringify({ role: 'human' }) }),
  reject: (id: string, reason: string) =>
    call<Proposal>(`/proposals/${id}/reject`, { method: 'POST', body: JSON.stringify({ reason, actor: 'human' }) }),
  guardianApprove: (id: string) =>
    USE_MOCKS
      ? Promise.resolve(mockGuardianApprove(id))
      : call<Proposal>(`/proposals/${id}/guardian-approve`, { method: 'POST' }),
  execute: (id: string) => call<{ txUrl: string }>(`/proposals/${id}/execute`, { method: 'POST' }),
}
