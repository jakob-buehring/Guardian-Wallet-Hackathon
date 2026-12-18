// Guardian-Wallet-Logo als Vektor: grünes Hexagon mit weißem Hexagon-G.
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={className} role="img" aria-label="Guardian Wallet">
      <polygon points="50,6 88.1,28 88.1,72 50,94 11.9,72 11.9,28" fill="none" stroke="#4CB782" strokeWidth="7" />
      <path d="M76.85,34.5 L50,19 L23.15,34.5 L23.15,65.5 L50,81 L76.85,65.5 L76.85,50 L50,50" fill="none" stroke="#FFFFFF" strokeWidth="7" />
    </svg>
  )
}

export function Logo({ className = '' }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <span aria-hidden="true" className="contents"><LogoMark className="size-8 shrink-0" /></span>
      <span className="font-logo text-xl leading-none text-white">
        <span className="font-bold">Guardian</span><span className="font-normal">Wallet</span>
      </span>
    </span>
  )
}
