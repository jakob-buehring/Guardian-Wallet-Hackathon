import { useEffect, useState } from 'react'
import { api, USE_MOCKS, type AgentEvent } from '@/lib/api'
import { Alert, SendIcon, Shield } from '@/components/Icons'
import { eur, usdc } from '@/lib/format'
import type { Actor, Proposal } from '@/mocks/proposals'

type Props = {
  proposals: Proposal[]
  onOpenProposal: (id: string) => void
}

const ACTORS: Record<Actor, { label: string; dot: string }> = {
  shopper: { label: 'Agent', dot: 'bg-lavender-soft' },
  guardian: { label: 'Wächter', dot: 'bg-ok' },
  human: { label: 'Du', dot: 'bg-mist' },
  system: { label: 'System', dot: 'bg-muted-2' },
}

const VERDICTS = {
  green: { title: 'Wächter: sieht sicher aus', box: 'bg-ok-soft text-jet', Icon: Shield },
  yellow: { title: 'Rückfrage', box: 'bg-clay text-mist', Icon: Alert },
  red: { title: 'Blockiert', box: 'bg-plum text-mist', Icon: Alert },
} as const

export function AgentScreen({ proposals, onOpenProposal }: Props) {
  const [draft, setDraft] = useState('')
  const [events, setEvents] = useState<AgentEvent[]>([])
  const [sending, setSending] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  useEffect(() => {
    if (USE_MOCKS) return
    let alive = true
    let last = -1
    const load = async () => {
      try {
        const e = await api.getEvents(last)
        if (!alive || e.length === 0) return
        last = e[e.length - 1].index
        setEvents((prev) => [...prev, ...e].slice(-100))
      } catch { /* API kurz weg: nächster Poll */ }
    }
    load()
    const t = setInterval(load, 1500)
    return () => { alive = false; clearInterval(t) }
  }, [])

  const send = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!draft.trim() || sending) return
    setSending(true)
    setErr(null)
    try {
      await api.startShopper(draft.trim())
      setDraft('')
    } catch (x) {
      setErr(x instanceof Error ? x.message : String(x))
    } finally {
      setSending(false)
    }
  }
  const newest = [...proposals].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]
  const history = newest ? [...newest.history].sort((a, b) => a.at.localeCompare(b.at)) : []
  const review = newest?.guardian
  const verdict = review ? VERDICTS[review.verdict] : null

  return (
    <div className="flex min-h-full flex-col gap-4 pb-6">
      <h1 className="px-4 pt-6 font-display text-[22px] font-semibold">Einkaufs-Agent</h1>

      <section className="mx-4 rounded-2xl bg-lavender p-3.5 text-jet">
        <div className="text-[11px] font-semibold tracking-wider">DEIN AUFTRAG</div>
        <p className="mt-1 text-[15px] font-semibold">{newest ? newest.memo : 'Noch kein Auftrag'}</p>
      </section>

      <section aria-live="polite" aria-label="Live-Verlauf" className="px-4">
        <ol className="flex flex-col gap-3">
          {events.map((ev) => (
            <li key={ev.index} className="flex items-start gap-3">
              <span className={`mt-1.5 size-2.5 shrink-0 rounded-full ${ACTORS[ev.agent].dot}`} aria-hidden="true" />
              <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                <div className="text-sm">
                  <strong>{ACTORS[ev.agent].label}</strong> <span className="text-muted-2">{ev.type}</span>
                </div>
                <div className="break-words rounded-[10px] bg-surface px-2.5 py-2 font-mono text-xs">{ev.text}</div>
              </div>
            </li>
          ))}
          {history.map((h, i) => (
            <li key={`${h.at}-${i}`} className="flex items-start gap-3">
              <span className={`mt-1.5 size-2.5 shrink-0 rounded-full ${ACTORS[h.actor].dot}`} aria-hidden="true" />
              <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                <div className="text-sm">
                  <strong>{ACTORS[h.actor].label}</strong> <span className="text-muted-2">{h.action}</span>
                </div>
                {h.detail && (
                  <div className="break-words rounded-[10px] bg-surface px-2.5 py-2 font-mono text-xs">{h.detail}</div>
                )}
              </div>
            </li>
          ))}
          {review && review.tools.length > 0 && (
            <li className="flex items-start gap-3">
              <span className="mt-1.5 size-2.5 shrink-0 rounded-full bg-ok" aria-hidden="true" />
              <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                <div className="text-sm"><strong>Wächter</strong> <span className="text-muted-2">Werkzeuge genutzt</span></div>
                <div className="flex flex-wrap gap-1.5">
                  {review.tools.map((t) => (
                    <span key={t} className="rounded-[10px] bg-surface px-2.5 py-2 font-mono text-xs">{t}</span>
                  ))}
                </div>
              </div>
            </li>
          )}
        </ol>
      </section>

      {newest && !review && (
        <div className="mx-4 flex items-center gap-2.5 rounded-2xl bg-surface p-3.5 text-sm motion-safe:animate-pulse">
          <Shield className="size-5 text-ok" />
          Wächter prüft …
        </div>
      )}

      {newest && review && verdict && (
        <section className={`mx-4 flex flex-col gap-3 rounded-2xl p-3.5 ${verdict.box}`}>
          <div className="flex items-center gap-2 font-semibold">
            <verdict.Icon className="size-5 shrink-0" />
            {verdict.title}
          </div>
          <div>
            <div className="font-display text-3xl font-semibold">{usdc(newest.amountUsdc)}</div>
            <div className="text-xs opacity-80">{eur(newest.amountUsdc)}</div>
          </div>
          {review.reasons.length > 0 && (
            <ul className="flex list-disc flex-col gap-1 pl-5 text-[13px]">
              {review.reasons.map((r) => <li key={r}>{r}</li>)}
            </ul>
          )}
          {newest.status === 'pending' && review.verdict !== 'red' && (
            <button
              type="button"
              onClick={() => onOpenProposal(newest.id)}
              className="h-12 w-full rounded-[14px] bg-jet font-semibold text-mist active:scale-[0.98] transition-[scale]"
            >
              Details ansehen und freigeben
            </button>
          )}
          {newest.status === 'executed' && (
            <div className="flex flex-col gap-1 text-sm">
              <strong>Ausgeführt</strong>
              {newest.executedTxHash && (
                <a
                  href={`https://testnet.snowtrace.io/tx/${newest.executedTxHash}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-11 items-center break-all font-mono text-xs underline"
                >
                  Transaktion auf Snowtrace ansehen
                </a>
              )}
            </div>
          )}
        </section>
      )}

      <form
        onSubmit={send}
        className="mt-auto flex items-end gap-2 px-4 pt-2"
      >
        <div className="flex flex-1 flex-col gap-1">
          <label htmlFor="agent-new-task" className="text-xs text-muted-2">Neuer Auftrag</label>
          <input
            id="agent-new-task"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="z. B. Papier A4 bestellen"
            className="h-12 rounded-[14px] bg-surface px-3.5 text-[15px] text-mist placeholder:text-muted-2"
          />
          {err && <p role="alert" className="text-xs text-plum">{err}</p>}
        </div>
        <button
          type="submit"
          disabled={USE_MOCKS || sending || !draft.trim()}
          title={USE_MOCKS ? 'Nur mit echter Wallet-API' : undefined}
          aria-label="Auftrag senden"
          className="flex size-12 shrink-0 items-center justify-center rounded-[14px] bg-lavender text-jet disabled:opacity-50"
        >
          <SendIcon className="size-5" />
        </button>
      </form>
    </div>
  )
}
