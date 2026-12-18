import { useState, type FormEvent } from 'react'
import { Shield } from '@/components/Icons'
import { api, USE_MOCKS } from '@/lib/api'
import { eur } from '@/lib/format'

const ADDR_RE = /^0x[0-9a-fA-F]{40}$/
const inputCls =
  'h-12 w-full bg-surface border border-line rounded-[14px] px-3.5 text-[15px] text-mist placeholder:text-muted-2 aria-[invalid=true]:border-clay'

export function SendScreen({ onDone }: { onDone: () => void }) {
  const [to, setTo] = useState('')
  const [amount, setAmount] = useState('')
  const [memo, setMemo] = useState('')
  const [errors, setErrors] = useState<{ to?: string; amount?: string }>({})
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)
  const [success, setSuccess] = useState(false)

  const normalized = amount.replace(',', '.').trim()
  const amountNum = Number(normalized)
  const amountValid = normalized !== '' && Number.isFinite(amountNum) && amountNum > 0

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (busy || success) return
    const next: { to?: string; amount?: string } = {}
    if (!ADDR_RE.test(to.trim())) next.to = 'Bitte eine gültige Adresse eingeben (0x + 40 Zeichen).'
    if (!amountValid) next.amount = 'Bitte einen Betrag größer als 0 eingeben.'
    setErrors(next)
    setFormError('')
    if (next.to || next.amount) return

    setBusy(true)
    try {
      if (USE_MOCKS) {
        setSuccess(true)
        setTimeout(onDone, 1200)
        return
      }
      await api.propose(to.trim(), normalized, memo.trim() || 'Zahlung')
      onDone()
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Senden fehlgeschlagen. Bitte erneut versuchen.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4 px-5 pb-6 pt-6">
      <h1 className="font-display text-[22px] font-semibold">Senden</h1>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="send-to" className="text-[13px] font-semibold text-muted-2">An (Adresse)</label>
        <input
          id="send-to"
          value={to}
          onChange={(e) => setTo(e.target.value)}
          placeholder="0x…"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          aria-invalid={!!errors.to}
          aria-describedby={errors.to ? 'send-to-err' : undefined}
          className={`${inputCls} font-mono`}
        />
        {errors.to && <p id="send-to-err" className="text-xs text-clay">{errors.to}</p>}
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="send-amount" className="text-[13px] font-semibold text-muted-2">Betrag (USDC)</label>
        <input
          id="send-amount"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          inputMode="decimal"
          placeholder="0.00"
          autoComplete="off"
          aria-invalid={!!errors.amount}
          aria-describedby={errors.amount ? 'send-amount-err send-amount-eur' : 'send-amount-eur'}
          className={inputCls}
        />
        <p id="send-amount-eur" className="text-xs text-muted-2" aria-live="polite">
          {amountValid ? eur(amountNum) : '\u00A0'}
        </p>
        {errors.amount && <p id="send-amount-err" className="text-xs text-clay">{errors.amount}</p>}
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="send-memo" className="text-[13px] font-semibold text-muted-2">Notiz</label>
        <input
          id="send-memo"
          value={memo}
          onChange={(e) => setMemo(e.target.value)}
          placeholder="Optional"
          autoComplete="off"
          className={inputCls}
        />
      </div>

      <div className="flex items-center gap-2.5 rounded-2xl bg-surface px-3.5 py-3 text-[13px]">
        <Shield className="size-5 shrink-0 text-ok" />
        <span>Der Wächter prüft jede Zahlung, bevor sie rausgeht.</span>
      </div>

      {formError && (
        <p role="alert" className="rounded-[14px] bg-plum px-3.5 py-3 text-[13px]">{formError}</p>
      )}
      {success && (
        <p role="status" className="rounded-[14px] bg-ok px-3.5 py-3 text-[13px] font-semibold text-jet">An den Wächter geschickt</p>
      )}

      <button
        type="submit"
        disabled={busy || success}
        className="h-14 w-full rounded-[18px] bg-lavender-soft text-[15px] font-semibold text-jet disabled:opacity-60 active:scale-[0.99] transition-[scale]"
      >
        {busy && !success ? 'Wird gesendet…' : 'Zur Prüfung senden'}
      </button>
    </form>
  )
}
