import type { SafeInfo } from '@/lib/api'
import { eur, hasSigned, shortAddr, usdc } from '@/lib/format'
import type { Proposal } from '@/mocks/proposals'
import { EmergencyBanner } from '@/screens/EmergencyScreen'
import { Alert, Cart, Chevron, Receive, SendIcon, Shield, Swap } from '@/components/Icons'

type Props = {
  safe: SafeInfo | null
  proposals: Proposal[]
  onOpenAgent: () => void
  onSend: () => void
  onReceive: () => void
  onEmergency: () => void
  onOpenProposal: (id: string) => void
}

export function HomeScreen({ safe, proposals, onOpenAgent, onSend, onReceive, onEmergency, onOpenProposal }: Props) {
  const waiting = proposals.find((p) => p.status === 'pending' && p.guardian && !hasSigned(p, 'human'))
  const checkedToday = proposals.filter((p) => p.guardian).length

  const actions = [
    { label: 'Senden', icon: SendIcon, onClick: onSend },
    { label: 'Empfangen', icon: Receive, onClick: onReceive },
    { label: 'Agent', icon: Cart, onClick: onOpenAgent, primary: true },
    { label: 'Tauschen', icon: Swap, onClick: () => {} },
  ]

  return (
    <div className="flex flex-col gap-4 pb-6">
      <header className="flex items-center gap-3 px-5 pt-6">
        <div className="flex size-9 items-center justify-center rounded-full bg-lavender font-semibold text-jet">J</div>
        <div className="flex-1">
          <div className="text-[15px] font-semibold">Janis' Wallet</div>
          <div className="text-xs text-muted-2">Avalanche Fuji · {safe ? shortAddr(safe.address) : '…'}</div>
        </div>
      </header>

      <section className="flex flex-col items-center gap-1 px-5 pt-4" aria-live="polite">
        <div className="font-display text-5xl font-semibold tracking-tight">{safe ? usdc(safe.usdcBalance) : '…'}</div>
        <div className="text-[15px] text-muted-2">{safe ? eur(safe.usdcBalance) : ''}</div>
      </section>

      <nav aria-label="Aktionen" className="flex justify-center gap-4 px-5 py-2">
        {actions.map(({ label, icon: Icon, onClick, primary }) => (
          <button key={label} onClick={onClick} className="flex min-w-16 flex-col items-center gap-1.5 text-xs active:scale-[0.97] transition-[scale]">
            <span className={`flex size-14 items-center justify-center rounded-[18px] ${primary ? 'bg-lavender text-jet' : 'bg-surface text-lavender-soft'}`}>
              <Icon className="size-[22px]" />
            </span>
            {label}
          </button>
        ))}
      </nav>

      <div className="mx-4 flex items-center gap-2.5 rounded-2xl bg-surface px-3.5 py-3 text-[13px]">
        <Shield className="size-5 text-ok" />
        <span className="flex-1">Wächter aktiv · {checkedToday} {checkedToday === 1 ? 'Zahlung' : 'Zahlungen'} geprüft</span>
        <button onClick={onEmergency} className="-my-2 min-h-11 px-1 text-xs text-muted-2 underline">Notausgang</button>
      </div>

      <EmergencyBanner onOpen={onEmergency} />

      {waiting && (
        <button
          onClick={() => onOpenProposal(waiting.id)}
          className={`mx-4 flex items-center gap-3 rounded-2xl p-3.5 text-left ${waiting.guardian?.verdict === 'yellow' ? 'bg-clay' : 'bg-granite'}`}
        >
          <Alert className="size-[22px] shrink-0" />
          <span className="flex-1 text-sm">
            <strong className="block">Freigabe nötig</strong>
            <span className="text-[13px]">Agent will {usdc(waiting.amountUsdc)} zahlen · {waiting.memo}</span>
          </span>
          <Chevron className="size-5" />
        </button>
      )}

      <h2 className="px-5 pt-1 text-[13px] font-semibold text-muted-2">Guthaben</h2>
      <ul className="flex flex-col gap-2 px-4">
        <li className="flex items-center gap-3 rounded-[14px] bg-surface p-3">
          <span className="flex size-9 items-center justify-center rounded-full bg-[#4E7FC4] text-[11px] font-semibold">USDC</span>
          <span className="flex-1">
            <span className="block text-[15px] font-semibold">USD Coin</span>
            <span className="block text-xs text-muted-2">{safe ? eur(safe.usdcBalance) : ''}</span>
          </span>
          <span className="text-[15px] font-semibold">{safe ? usdc(safe.usdcBalance) : '…'}</span>
        </li>
      </ul>
    </div>
  )
}
