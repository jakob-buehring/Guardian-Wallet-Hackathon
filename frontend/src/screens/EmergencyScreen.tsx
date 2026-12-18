import { useEffect, useState, type FormEvent } from 'react'
import { Alert, Shield } from '@/components/Icons'
import { shortAddr, usdc } from '@/lib/format'
import type { SafeInfo } from '@/lib/api'

// Notausgang (Zodiac Delay Modifier): Mensch zieht allein ab, aber erst nach 7 Tagen.
// Nur Demo-Zustand im Browser (kein Backend, keine Keys).
const KEY = 'gw-emergency'
const DELAY_MS = 7 * 24 * 60 * 60 * 1000
const ADDR_RE = /^0x[0-9a-fA-F]{40}$/

type State =
  | { phase: 'idle' }
  | { phase: 'pending'; to: string; startedAt: number }
  | { phase: 'done'; to: string }
  | { phase: 'rescued' }

const EVENT = 'gw-emergency'
function read(): State {
  try { return JSON.parse(localStorage.getItem(KEY) ?? '') as State } catch { return { phase: 'idle' } }
}
function write(s: State) {
  localStorage.setItem(KEY, JSON.stringify(s))
  window.dispatchEvent(new Event(EVENT))
}

export function useEmergency() {
  const [state, setState] = useState<State>(read)
  useEffect(() => {
    const on = () => setState(read())
    window.addEventListener(EVENT, on)
    return () => window.removeEventListener(EVENT, on)
  }, [])
  return [state, write] as const
}

function useNow() {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])
  return now
}

function left(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000))
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60)
  return `${d} T ${String(h).padStart(2, '0')} Std ${String(m).padStart(2, '0')} Min`
}

const card = 'rounded-2xl bg-surface p-4'
const btn = 'min-h-12 rounded-[14px] px-5 text-[15px] font-semibold active:scale-[0.97] transition-[scale] disabled:opacity-50'

/** Rotes Banner für Home: Notausgang läuft. */
export function EmergencyBanner({ onOpen }: { onOpen: () => void }) {
  const [state] = useEmergency()
  if (state.phase !== 'pending') return null
  return (
    <button onClick={onOpen} className="mx-4 flex items-center gap-3 rounded-2xl bg-plum p-3.5 text-left">
      <Alert className="size-[22px] shrink-0" />
      <span className="flex-1 text-sm">
        <strong className="block">Notausgang gestartet</strong>
        <span className="text-[13px]">Warst du das nicht? Jetzt prüfen.</span>
      </span>
    </button>
  )
}

export function EmergencyScreen({ safe }: { safe: SafeInfo | null }) {
  const [state, set] = useEmergency()
  const now = useNow()
  const [to, setTo] = useState('')
  const [err, setErr] = useState('')
  const [sure, setSure] = useState(false)

  function start(e: FormEvent) {
    e.preventDefault()
    if (!ADDR_RE.test(to.trim())) return setErr('Bitte eine gültige Adresse eingeben (0x + 40 Zeichen).')
    if (!sure) return setErr('Bitte bestätige, dass du die 7 Tage Wartezeit verstanden hast.')
    set({ phase: 'pending', to: to.trim(), startedAt: Date.now() })
  }

  const balance = safe ? usdc(safe.usdcBalance) : '…'

  return (
    <div className="flex flex-col gap-4 px-5 pb-6 pt-6">
      <h1 className="font-display text-[22px] font-semibold">Notausgang</h1>

      {state.phase === 'idle' && (
        <form onSubmit={start} noValidate className="flex flex-col gap-4">
          <p className="text-[15px] text-muted-2">
            Du musst weder uns noch dem Wächter vertrauen. Blockiert der Wächter (Ausfall, Fehler, du willst weg), ziehst du dein Geld
            allein ab. Damit ein Dieb mit deinem Schlüssel das nicht sofort kann, gibt es eine Wartezeit von 7 Tagen.
          </p>
          <ol className={`${card} flex flex-col gap-3 text-sm`}>
            <li><strong>1. Starten:</strong> Die Auszahlung kommt in eine Warteschlange.</li>
            <li><strong>2. 7 Tage warten:</strong> Der Wächter warnt dich sofort. Warst du es nicht, rettet ihr das Geld gemeinsam ohne Wartezeit.</li>
            <li><strong>3. Ausführen:</strong> Danach geht das ganze Guthaben ({balance}) an deine Adresse.</li>
          </ol>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="em-to" className="text-[13px] font-semibold text-muted-2">Ziel-Adresse (deine neue Wallet)</label>
            <input
              id="em-to"
              value={to}
              onChange={(e) => { setTo(e.target.value); setErr('') }}
              placeholder="0x…"
              autoComplete="off"
              aria-invalid={!!err && !ADDR_RE.test(to.trim())}
              className="h-12 w-full rounded-[14px] border border-line bg-surface px-3.5 font-mono text-[15px] placeholder:text-muted-2 aria-[invalid=true]:border-clay"
            />
          </div>
          <label className="flex min-h-11 items-center gap-3 text-sm">
            <input type="checkbox" checked={sure} onChange={(e) => { setSure(e.target.checked); setErr('') }} className="size-5 accent-lavender" />
            Ich verstehe: Das Geld ist erst in 7 Tagen verfügbar.
          </label>
          {err && <p role="alert" className="text-sm text-clay">{err}</p>}
          <button className={`${btn} bg-plum`}>Notausgang starten</button>
        </form>
      )}

      {state.phase === 'pending' && (() => {
        const remaining = state.startedAt + DELAY_MS - now
        const ready = remaining <= 0
        const pct = Math.min(100, ((now - state.startedAt) / DELAY_MS) * 100)
        return (
          <>
            <div role="alert" className="flex gap-3 rounded-2xl bg-plum p-4 text-sm">
              <Alert className="size-[22px] shrink-0" />
              <div>
                <strong className="block">Wächter-Warnung</strong>
                Am {new Date(state.startedAt).toLocaleString('de-AT')} wurde der Notausgang gestartet. Warst du das nicht, ist dein
                Schlüssel vermutlich gestohlen. Rette das Geld jetzt zusammen mit dem Wächter.
              </div>
            </div>

            <div className={card} aria-live="polite">
              <div className="text-[13px] text-muted-2">{ready ? 'Wartezeit vorbei' : 'Verfügbar in'}</div>
              <div className="mt-1 font-display text-3xl font-semibold tabular-nums">{ready ? 'Jetzt' : left(remaining)}</div>
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-jet" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
                <div className="h-full rounded-full bg-lavender transition-[width]" style={{ width: `${pct}%` }} />
              </div>
              <div className="mt-3 text-sm text-muted-2">{balance} an <span className="font-mono">{shortAddr(state.to)}</span></div>
            </div>

            {ready ? (
              <button onClick={() => set({ phase: 'done', to: state.to })} className={`${btn} bg-lavender text-jet`}>Jetzt ausführen</button>
            ) : (
              <button onClick={() => set({ ...state, startedAt: Date.now() - DELAY_MS })} className={`${btn} bg-granite`}>
                Demo: 7 Tage vorspulen
              </button>
            )}
            <button onClick={() => set({ phase: 'rescued' })} className={`${btn} bg-ok text-jet`}>Das war ich nicht: Geld retten</button>
            <button onClick={() => set({ phase: 'idle' })} className="min-h-11 text-sm text-muted-2 underline">Notausgang abbrechen</button>
          </>
        )
      })()}

      {state.phase === 'done' && (
        <div className={`${card} flex flex-col items-center gap-2 text-center`}>
          <Shield className="size-10 text-ok" />
          <strong className="text-lg">Ausgezahlt</strong>
          <p className="text-sm text-muted-2">Dein Guthaben ist auf dem Weg zu <span className="font-mono">{shortAddr(state.to)}</span>. Ganz ohne Wächter.</p>
          <button onClick={() => set({ phase: 'idle' })} className="min-h-11 text-sm text-muted-2 underline">Demo zurücksetzen</button>
        </div>
      )}

      {state.phase === 'rescued' && (
        <div className={`${card} flex flex-col items-center gap-2 text-center`}>
          <Shield className="size-10 text-ok" />
          <strong className="text-lg">Geld gerettet</strong>
          <p className="text-sm text-muted-2">
            Du und der Wächter habt gemeinsam signiert (2 von 2). Die Auszahlung des Diebs ist abgebrochen, dein Guthaben liegt in
            einer neuen, sicheren Wallet.
          </p>
          <button onClick={() => set({ phase: 'idle' })} className="min-h-11 text-sm text-muted-2 underline">Demo zurücksetzen</button>
        </div>
      )}
    </div>
  )
}
