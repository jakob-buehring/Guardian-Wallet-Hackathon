import { useState, type ComponentType } from 'react'

type Item<T extends string> = { id: T; label: string; icon: ComponentType<{ className?: string }> }

const ROW = 52 // px pro Eintrag (h-[52px])

// Desktop-Navigation: alle Bereiche sichtbar, ein Klick springt direkt hin.
// Spielerei nur fürs Auge: die aktive Markierung gleitet weich zum neuen Eintrag,
// ein heller Schatten folgt der Maus. Pfeiltasten wechseln den Bereich.
export function WheelNav<T extends string>({ items, active, onChange }: { items: Item<T>[]; active: T; onChange: (id: T) => void }) {
  const idx = Math.max(0, items.findIndex((i) => i.id === active))
  const [hover, setHover] = useState<number | null>(null)

  const move = (dir: 1 | -1) => onChange(items[(idx + dir + items.length) % items.length].id)

  return (
    <nav
      aria-label="Bereiche"
      className="relative"
      onMouseLeave={() => setHover(null)}
      onKeyDown={(e) => {
        if (e.key === 'ArrowDown') { e.preventDefault(); move(1) }
        if (e.key === 'ArrowUp') { e.preventDefault(); move(-1) }
      }}
    >
      {/* Hover-Schatten */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 rounded-2xl bg-surface/50 transition-[transform,opacity] duration-200 ease-out motion-reduce:transition-none"
        style={{ height: ROW, transform: `translateY(${(hover ?? idx) * ROW}px)`, opacity: hover === null || hover === idx ? 0 : 1 }}
      />
      {/* Aktive Markierung */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 rounded-2xl border border-line bg-surface transition-transform duration-[420ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
        style={{ height: ROW, transform: `translateY(${idx * ROW}px)` }}
      >
        <span className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-full bg-lavender-soft" />
      </div>
      <ul className="relative">
        {items.map((item, i) => {
          const Icon = item.icon
          const on = i === idx
          return (
            <li key={item.id}>
              <button
                onClick={() => onChange(item.id)}
                onMouseEnter={() => setHover(i)}
                aria-current={on ? 'page' : undefined}
                className={`flex h-[52px] w-full items-center gap-3 rounded-2xl px-4 text-left font-display text-[17px] transition-colors duration-200 ${on ? 'font-semibold text-mist' : 'text-muted-2 hover:text-mist'}`}
              >
                <Icon className={`size-5 transition-colors duration-200 ${on ? 'text-lavender-soft' : ''}`} />
                {item.label}
              </button>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
