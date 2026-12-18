import { useEffect, useRef, useState } from 'react'
import { api, USE_MOCKS } from '@/lib/api'
import { eur, shortAddr, usdc, hasSigned } from '@/lib/format'
import type { Proposal } from '@/mocks/proposals'
import { Alert, Cart, Shield } from '@/components/Icons'

type Props = { proposal: Proposal; onClose: () => void }
type Busy = null | 'approve' | 'reject'

export function ProposalScreen({ proposal, onClose }: Props) {
  const verdict = proposal.guardian?.verdict
  const isRed = verdict === 'red' || proposal.status === 'rejected'
  const isYellow = !isRed && verdict === 'yellow'
  const reviewing = !isRed && !verdict // noch kein Wächter-Urteil
  const [busy, setBusy] = useState<Busy>(null)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<null | { txUrl?: string }>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const closeRef = useRef(onClose)
  closeRef.current = onClose

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeRef.current()
    }
    window.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    rootRef.current?.querySelector<HTMLButtonElement>('button')?.focus()
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [])

  const reasons = proposal.guardian?.reasons ?? []
  const tools = proposal.guardian?.tools ?? []
  const humanSigned = hasSigned(proposal, 'human')
  const guardianSigned = hasSigned(proposal, 'guardian')
  const proposerLabel = proposal.proposer === 'human' ? 'Du möchtest zahlen' : 'Einkaufs-Agent möchte zahlen'

  const waitingGuardianSig = !USE_MOCKS && verdict === 'green' && !isRed && !guardianSigned
  const approveDisabled = busy !== null || reviewing || waitingGuardianSig

  async function approve() {
    setBusy('approve')
    setError(null)
    try {
      if (USE_MOCKS) {
        proposal.status = 'executed'
        proposal.history.push({ at: new Date().toISOString(), actor: 'human', action: 'sign' })
        if (!guardianSigned) proposal.history.push({ at: new Date().toISOString(), actor: 'guardian', action: 'sign' })
        setDone({})
        setTimeout(() => closeRef.current(), 1200)
        return
      }
      if (!humanSigned) await api.signAsHuman(proposal.id)
      const fresh = await api.getProposal(proposal.id)
      // Gelb: Wächter signiert erst jetzt. Die Wallet verweigert das bei Rot.
      if (!hasSigned(fresh, 'guardian')) await api.guardianApprove(proposal.id)
      const res = await api.execute(proposal.id)
      setDone({ txUrl: res.txUrl })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unbekannter Fehler')
      setBusy(null)
    }
  }

  async function reject() {
    setBusy('reject')
    setError(null)
    try {
      if (USE_MOCKS) {
        proposal.status = 'rejected'
        proposal.rejectReason = 'Vom Menschen abgelehnt'
      } else await api.reject(proposal.id, 'Vom Menschen abgelehnt')
      closeRef.current()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unbekannter Fehler')
      setBusy(null)
    }
  }

  const shell = `fixed inset-0 z-50 overflow-y-auto overscroll-contain text-mist ${isRed ? 'bg-plum' : 'bg-jet'} lg:bg-black/70 lg:p-8`
  const panel = `mx-auto flex min-h-full max-w-[430px] flex-col gap-5 px-5 pb-8 pt-10 lg:min-h-0 lg:max-w-[480px] lg:rounded-[28px] lg:px-8 lg:shadow-2xl ${isRed ? 'lg:bg-plum' : 'lg:bg-jet'}`

  if (isRed) {
    return (
      <div ref={rootRef} className={shell} role="dialog" aria-modal="true" aria-labelledby="proposal-title">
        <div className={panel}>
          <Shield className="size-10" />
          <h1 id="proposal-title" className="font-display text-[32px] font-semibold leading-tight">{verdict === 'red' ? 'Der Wächter hat blockiert' : 'Abgelehnt'}</h1>
          <p className="text-[15px]">
            {usdc(proposal.amountUsdc)} an {shortAddr(proposal.to)} · {proposal.memo}
          </p>
          <ul className="flex flex-col gap-2 text-[15px]">
            {reasons.map((r) => (
              <li key={r} className="rounded-[14px] bg-plum-deep px-4 py-3">{r}</li>
            ))}
          </ul>
          {proposal.rejectReason && (
            <p className="text-sm"><span className="opacity-80">Grund: </span>{proposal.rejectReason}</p>
          )}
          {tools.length > 0 && (
            <div className="rounded-[14px] bg-plum-deep p-4">
              <div className="mb-2 text-xs opacity-80">Geprüft mit</div>
              <div className="font-mono text-[13px]">{tools.join(' · ')}</div>
            </div>
          )}
          <div className="flex-1" />
          <button onClick={onClose} className="h-14 min-h-11 w-full rounded-[18px] bg-mist text-base font-semibold text-plum active:scale-[0.98]">
            Verstanden
          </button>
        </div>
      </div>
    )
  }

  const pill = (label: string, ok: boolean) => (
    <span className={`rounded-full px-3 py-1.5 text-xs font-medium ${ok ? 'bg-ok text-jet' : 'bg-granite text-muted-2'}`}>
      {ok ? `${label} ✓` : `${label} · ausstehend`}
    </span>
  )

  return (
    <div ref={rootRef} className={shell} role="dialog" aria-modal="true" aria-labelledby="proposal-title">
      <div className={panel}>
        <div className="flex items-center gap-2.5">
          <span className="flex size-10 items-center justify-center rounded-full bg-surface text-lavender">
            <Cart className="size-[22px]" />
          </span>
          <div>
            {isYellow && <div className="text-[11px] font-semibold tracking-wider text-clay">RÜCKFRAGE VOM WÄCHTER</div>}
            <h1 id="proposal-title" className="text-[15px] font-semibold">{proposerLabel}</h1>
          </div>
        </div>

        <div className="flex flex-col items-center gap-1 py-2">
          <div className="font-display text-[56px] font-semibold leading-none tracking-tight">{usdc(proposal.amountUsdc)}</div>
          <div className="text-[15px] text-muted-2">{eur(proposal.amountUsdc)}</div>
        </div>

        <dl className="flex flex-col divide-y divide-line rounded-[18px] bg-surface px-4 text-sm">
          <div className="flex justify-between gap-4 py-3"><dt className="text-muted-2">Produkt</dt><dd className="text-right">{proposal.memo}</dd></div>
          <div className="flex justify-between gap-4 py-3"><dt className="text-muted-2">An</dt><dd className="font-mono">{shortAddr(proposal.to)}</dd></div>
          <div className="flex justify-between gap-4 py-3"><dt className="text-muted-2">Netzwerk</dt><dd>Avalanche Fuji</dd></div>
        </dl>

        <div className={`rounded-[18px] p-4 ${reviewing ? 'bg-surface text-mist' : isYellow ? 'bg-clay text-mist' : 'bg-ok-soft text-jet'}`}>
          <div className="mb-2 flex items-center gap-2 font-semibold">
            {isYellow ? <Alert className="size-5" /> : <Shield className="size-5" />}
            {reviewing ? 'Wächter prüft …' : isYellow ? 'Wächter: bitte prüfen' : 'Wächter: sieht sicher aus'}
          </div>
          <ul className="flex flex-col gap-1 text-sm">
            {reasons.map((r) => <li key={r}>{r}</li>)}
          </ul>
          {tools.length > 0 && <div className="mt-3 font-mono text-xs opacity-80">{tools.join(' · ')}</div>}
        </div>

        <div className="flex flex-wrap gap-2">
          {pill('Wächter', guardianSigned)}
          {pill('Du', humanSigned || !!done)}
        </div>

        <div className="flex-1" />

        {error && <p role="alert" className="text-sm text-clay">{error}</p>}
        {done ? (
          <div role="status" className="flex flex-col items-center gap-2 rounded-[18px] bg-surface p-4 text-center">
            <div className="font-semibold">{done.txUrl ? 'Ausgeführt' : 'Freigegeben ✓'}</div>
            {done.txUrl && (
              <a href={done.txUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center text-sm text-lavender-soft underline">
                Transaktion ansehen
              </a>
            )}
            {done.txUrl && (
              <button onClick={onClose} className="h-12 min-h-11 w-full rounded-[18px] bg-lavender-soft font-semibold text-jet">Schließen</button>
            )}
          </div>
        ) : (
          <div className="flex gap-3">
            <button
              onClick={reject}
              disabled={busy !== null}
              className="h-14 min-h-11 flex-1 rounded-[18px] border border-mist font-semibold disabled:opacity-60 active:scale-[0.98]"
            >
              {busy === 'reject' ? 'Wird abgelehnt…' : 'Ablehnen'}
            </button>
            <button
              onClick={approve}
              disabled={approveDisabled}
              className="h-14 min-h-11 flex-1 rounded-[18px] bg-lavender-soft font-semibold text-jet disabled:opacity-60 active:scale-[0.98]"
            >
              {busy === 'approve'
                ? 'Wird freigegeben…'
                : reviewing
                  ? 'Wächter prüft …'
                  : waitingGuardianSig
                    ? 'Wächter signiert …'
                    : isYellow
                      ? 'Trotzdem zahlen'
                      : 'Freigeben'}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
