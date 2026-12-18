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
    const load = async () => {
      try {
        const [s, p] = await Promise.all([api.getSafe(), api.getProposals()])
        if (!alive) return
        setSafe(s)
        setProposals(p)
        setError(null)
      } catch (e) {
        if (alive) setError(e instanceof Error ? e.message : String(e))
      }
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
