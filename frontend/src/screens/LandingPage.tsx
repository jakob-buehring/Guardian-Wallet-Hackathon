import { useEffect, useRef } from 'react'
import { Alert, Cart } from '@/components/Icons'
import { Logo } from '@/components/Logo'

const faqs = [
  { q: 'Was kostet Guardian?', a: '[PREIS / MODELL] – zum Beispiel ein kleiner Aufschlag pro Agent-Aufruf.' },
  { q: 'Welche Coins kann ich nutzen?', a: 'Im Moment USDC auf Avalanche. Weitere Coins und Netzwerke folgen.' },
  { q: 'Was passiert, wenn der Wächter falsch liegt?', a: 'Er gibt nichts frei, ohne dass du es siehst. Bei Unklarheit fragt er dich (Gelb). Du entscheidest am Ende selbst.' },
  { q: 'Was, wenn ich mein Handy verliere?', a: '[ANTWORT] – zum Beispiel: Mit deiner Wiederherstellungs-Phrase stellst du die Wallet auf einem neuen Gerät wieder her.' },
  { q: 'Kann der Einkaufs-Agent allein bezahlen?', a: 'Nein. Er kann nur vorschlagen. Jede Zahlung braucht die Unterschrift des Wächters und deine.' },
]

// Erklär-Website vor der App. Texte im Hero: Janis' Slogan (nicht ändern).
export function LandingPage({ onStart }: { onStart: () => void }) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const heroRef = useRef<HTMLElement>(null)

  // Scroll-Fortschritt 0..1 über die ersten 120 px → Rahmen + Rundung am Hero.
  // Einmal eingerahmt, bleibt der Rahmen (geht beim Hochscrollen nicht zurück auf Vollbild).
  useEffect(() => {
    let raf = 0
    let max = 0
    const update = () => {
      raf = 0
      max = Math.max(max, Math.min(Math.max(window.scrollY / 120, 0), 1))
      const p = max
      heroRef.current?.style.setProperty('--p', p.toFixed(3))
    }
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(update) }
    update()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => { window.removeEventListener('scroll', onScroll); cancelAnimationFrame(raf) }
  }, [])

  const steps = [
    { n: '01', title: 'Du gibst einen Auftrag', text: 'Zum Beispiel: Kauf Druckerpapier, max. 20 USDC. Dein Einkaufs-Agent sucht und vergleicht selbst.' },
    { n: '02', title: 'Der Wächter prüft', text: 'Bevor Geld rausgeht, prüft ein zweiter Agent Shop, Betrag und was wirklich in der Zahlung steckt.' },
    { n: '03', title: 'Du entscheidest', text: 'Passt alles, gibst du mit einem Tipp frei. Ist etwas faul, blockiert der Wächter und erklärt dir warum.' },
  ]

  return (
    <div className="min-h-dvh bg-jet">
      {/* Hero füllt zuerst den ganzen Screen. Die ersten 120 px Scroll ziehen den Rahmen ein (sticky), danach normales Scrollen. */}
      <div ref={wrapRef} style={{ height: 'calc(100dvh + 120px)' }}>
        <section ref={heroRef} className="hero-frame sticky top-0 h-dvh overflow-hidden bg-black text-mist">
          <div className="intro-bg absolute inset-0">
            <img src="/hero-wu.jpg" alt="" className="size-full object-cover object-[55%_45%]" />
            <div className="absolute inset-0 bg-jet/55" />
          </div>
          <div className="relative mx-auto flex h-full max-w-[1240px] flex-col gap-10 px-5 pb-10 pt-6 sm:px-10">
            <header className="intro-rest flex flex-wrap items-center gap-6">
              <Logo />
              <nav aria-label="Hauptnavigation" className="hidden flex-1 gap-7 text-[15px] md:flex">
                <a href="#so-gehts" className="hover:text-white">So funktioniert's</a>
                <a href="#sicherheit" className="hover:text-white">Sicherheit</a>
              </nav>
              <button onClick={onStart} className="ml-auto rounded-full bg-jet px-5 py-3 text-[15px] font-semibold active:scale-[0.97] transition-[scale]">
                App öffnen
              </button>
            </header>

            <div className="flex flex-1 flex-wrap content-center items-center gap-12">
              <div className="flex min-w-0 flex-[1_1_480px] flex-col gap-6">
                <h1 className="font-display text-[clamp(52px,8vw,92px)] font-semibold leading-[0.98] tracking-[-0.035em]">
                  <span className="block overflow-hidden"><span className="intro-word" style={{ animationDelay: '200ms' }}>Private.</span></span>
                  <span className="block overflow-hidden"><span className="intro-word" style={{ animationDelay: '550ms' }}>Autonomous.</span></span>
                  <span className="block overflow-hidden"><span className="intro-word" style={{ animationDelay: '900ms' }}>Mobile.</span></span>
                </h1>
                <div className="intro-rest flex flex-col gap-6">
                  <p className="font-serif text-[clamp(28px,3.5vw,40px)] italic leading-tight text-[#E7D7EF]">
                    The future of money has arrived.
                  </p>
                  <p className="max-w-[460px] text-lg leading-relaxed text-[#DCE3DE]">
                    Deine eigene Wallet. Ein Agent kauft für dich ein, ein Wächter prüft jede Zahlung. Ohne Bank dazwischen.
                  </p>
                  <div className="flex flex-wrap gap-3">
                    <button onClick={onStart} className="rounded-full bg-lavender-soft px-6 py-4 font-semibold text-jet active:scale-[0.97] transition-[scale]">
                      Jetzt starten
                    </button>
                    <a href="#so-gehts" className="rounded-full border border-mist px-6 py-[15px] font-medium">So funktioniert der Wächter</a>
                  </div>
                </div>
              </div>

              <div aria-hidden="true" className="intro-rest hidden min-w-[280px] flex-[0_1_360px] flex-col gap-3.5 lg:flex">
                <div className="flex flex-col items-center gap-1.5 rounded-[28px] border border-line bg-jet px-6 py-7">
                  <span className="text-sm text-muted-2">Guthaben</span>
                  <span className="font-display text-5xl font-semibold tracking-tight">1.320 USDC</span>
                  <span className="text-[13px] text-muted-2">≈ 1.220 € · 2 von 2 Unterschriften</span>
                </div>
                <div className="flex flex-col gap-3 rounded-[20px] bg-mist p-4 text-jet">
                  <div className="flex items-center gap-3">
                    <span className="flex size-10 items-center justify-center rounded-xl bg-lavender"><Cart className="size-5" /></span>
                    <span className="flex-1"><span className="block text-[15px] font-semibold">Druckerpapier A4</span><span className="block text-[13px] text-[#4A5A50]">Einkaufs-Agent · gerade eben</span></span>
                    <span className="text-[15px] font-semibold">−12 USDC</span>
                  </div>
                  <div className="flex gap-2 text-[13px] font-medium">
                    <span className="rounded-full bg-[#DCE7DF] px-2.5 py-1.5">Wächter ✓</span>
                    <span className="rounded-full bg-[#DCE7DF] px-2.5 py-1.5">Du ✓</span>
                  </div>
                </div>
                <div className="flex items-center gap-3 rounded-[20px] bg-plum px-4 py-3.5 text-sm">
                  <Alert className="size-5 shrink-0" />
                  <span><strong>Blockiert:</strong> „shop-deals24“ wollte Zugriff auf dein ganzes Guthaben.</span>
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>

      <div className="intro-rest bg-jet">
      <section id="so-gehts" className="mx-auto max-w-[1240px] px-5 py-20 sm:px-10">
        <h2 className="max-w-[640px] font-display text-[clamp(32px,4vw,52px)] font-semibold leading-tight tracking-tight">
          Zwei Agents, eine Regel: <span className="font-serif font-normal italic text-lavender-soft">nichts geht raus ohne zweiten Blick.</span>
        </h2>
        <ol className="mt-12 grid gap-px overflow-hidden rounded-[20px] bg-line md:grid-cols-3">
          {steps.map((s) => (
            <li key={s.n} className="flex flex-col gap-3 bg-jet p-7">
              <span className="font-mono text-sm text-lavender-soft">{s.n}</span>
              <h3 className="font-display text-2xl font-semibold">{s.title}</h3>
              <p className="leading-relaxed text-[#DCE3DE]">{s.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section id="sicherheit" className="mx-auto mb-4 max-w-[1240px] rounded-[20px] bg-granite px-5 py-14 sm:px-10">
        <div className="flex flex-wrap items-end justify-between gap-8">
          <div className="max-w-[560px]">
            <h2 className="font-display text-[clamp(28px,3.5vw,44px)] font-semibold leading-tight">Dein Geld liegt in deiner Wallet. Nicht bei uns.</h2>
            <p className="mt-4 text-lg leading-relaxed text-[#DCE3DE]">Jede Zahlung braucht zwei Unterschriften: deine und die des Wächters. Der Einkaufs-Agent kann nur vorschlagen, nie allein bezahlen.</p>
          </div>
          <button onClick={onStart} className="rounded-full bg-lavender-soft px-6 py-4 font-semibold text-jet active:scale-[0.97] transition-[scale]">Jetzt starten</button>
        </div>
      </section>
      <section id="faq" className="mx-auto max-w-[900px] px-5 py-20 sm:px-10">
        <h2 className="font-display text-[clamp(28px,3.5vw,44px)] font-semibold leading-tight">Häufige Fragen</h2>
        <div className="mt-8 divide-y divide-line border-y border-line">
          {faqs.map((f) => (
            <details key={f.q} className="group py-5">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-6 font-display text-lg font-semibold">
                {f.q}
                <span aria-hidden="true" className="text-2xl text-lavender-soft transition-transform duration-200 group-open:rotate-45 motion-reduce:transition-none">+</span>
              </summary>
              <p className="mt-3 max-w-[680px] leading-relaxed text-[#DCE3DE]">{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      <footer className="border-t border-surface">
        <div className="mx-auto flex max-w-[1240px] flex-col gap-8 px-5 py-12 sm:px-10">
          <div className="flex flex-wrap items-start justify-between gap-8">
            <div className="max-w-[360px]">
              <Logo />
              <p className="mt-4 text-sm leading-relaxed text-muted-2">Ein Projekt vom Grok Build Hackathon Vienna 2026 an der WU Wien.</p>
            </div>
            <nav aria-label="Rechtliches" className="flex flex-col gap-3 text-sm">
              <a href="#/impressum" className="hover:text-white">Impressum</a>
              <a href="#/datenschutz" className="hover:text-white">Datenschutz</a>
              <a href="mailto:[EMAIL]" className="hover:text-white">Kontakt</a>
            </nav>
          </div>
          <div className="rounded-2xl bg-surface p-4 text-[13px] leading-relaxed text-muted-2">
            <strong className="text-mist">Testnet · kein echtes Geld.</strong> Diese Demo läuft auf Avalanche Fuji. Kryptowerte können stark an Wert verlieren, und Blockchain-Zahlungen lassen sich nicht rückgängig machen. Keine Anlageberatung.
          </div>
          <p className="text-xs text-muted-2">© 2026 [TEAM-NAME]</p>
        </div>
      </footer>
      </div>
    </div>
  )
}
