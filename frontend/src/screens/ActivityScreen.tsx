import { Cart, SendIcon } from '@/components/Icons'
import { usdc } from '@/lib/format'
import type { Proposal, ProposalStatus } from '@/mocks/proposals'

type Props = {
  proposals: Proposal[]
  onOpenProposal: (id: string) => void
}

const STATUS: Record<ProposalStatus, { label: string; cls: string }> = {
  pending: { label: 'Offen', cls: 'bg-granite text-mist' },
  executed: { label: 'Ausgeführt', cls: 'bg-ok text-jet' },
  rejected: { label: 'Blockiert', cls: 'bg-plum text-mist' },
  stale: { label: 'Veraltet', cls: 'bg-line text-mist' },
}

export function ActivityScreen({ proposals, onOpenProposal }: Props) {
  const sorted = [...proposals].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())

  return (
    <div className="flex flex-col gap-4 pb-6">
      <h1 className="px-5 pt-6 font-display text-[22px] font-semibold">Aktivität</h1>
      {sorted.length === 0 ? (
        <p className="px-5 py-10 text-center text-[15px] text-muted-2">Noch keine Zahlungen</p>
      ) : (
        <ul className="flex flex-col gap-2 px-4">
          {sorted.map((p) => {
            const Icon = p.proposer === 'shopper' ? Cart : SendIcon
            const st = STATUS[p.status]
            const time = new Date(p.createdAt).toLocaleTimeString('de-AT', { hour: '2-digit', minute: '2-digit' })
            return (
              <li key={p.id}>
                <button
                  onClick={() => onOpenProposal(p.id)}
                  className="flex min-h-14 w-full items-center gap-3 rounded-[14px] bg-surface p-3 text-left active:scale-[0.99] transition-[scale]"
                >
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-granite text-lavender-soft">
                    <Icon className="size-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-semibold">{p.memo}</span>
                    <span className="block text-xs text-muted-2">
                      {p.proposer === 'shopper' ? 'Agent' : 'Du'} · {time}
                    </span>
                  </span>
                  <span className="flex shrink-0 flex-col items-end gap-1">
                    <span className="text-[15px] font-semibold">{usdc(p.amountUsdc)}</span>
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${st.cls}`}>{st.label}</span>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
