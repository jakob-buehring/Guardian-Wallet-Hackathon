import { useEffect, useState } from 'react'
import { api, USE_MOCKS, type SafeInfo } from '@/lib/api'
import { SCENARIO_EVENT, type Proposal } from '@/mocks/proposals'

// Fragt Safe + Proposals alle 1,5 s ab (die Wallet-API hat keinen Stream).
export function useWallet(intervalMs = 1500) {
  const [safe, setSafe] = useState<SafeInfo | null>(null)
  const [proposals, setProposals] = useState<Proposal[]>([])
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    let lastSafe = 0
    const load = async () => {
      const wantSafe = Date.now() - lastSafe >= 5000
      if (wantSafe) lastSafe = Date.now()
      const [s, p] = await Promise.allSettled([wantSafe ? api.getSafe() : Promise.reject(null), api.getProposals()])
      if (!alive) return
      if (s.status === 'fulfilled') setSafe(s.value) // sonst: letztes gutes Ergebnis behalten
      if (p.status === 'fulfilled') {
        setProposals(p.value)
        setError(null)
      } else setError(p.reason instanceof Error ? p.reason.message : String(p.reason))
    }
    load()
    const t = setInterval(load, intervalMs)
    // Demo-Szenario gewechselt → sofort neu laden statt bis zum nächsten Intervall warten
    if (USE_MOCKS) window.addEventListener(SCENARIO_EVENT, load)
    return () => {
      alive = false
      clearInterval(t)
      window.removeEventListener(SCENARIO_EVENT, load)
    }
  }, [intervalMs])

  return { safe, proposals, error }
}
