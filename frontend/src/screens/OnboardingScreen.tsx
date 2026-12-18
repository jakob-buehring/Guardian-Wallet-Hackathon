import { useEffect, useState, type FormEvent } from 'react'
import { Logo } from '@/components/Logo'
import { Shield } from '@/components/Icons'

// Onboarding-Mockup. DEMO: Die Wörter sind kein echter Schlüssel und werden nirgends gespeichert.
// Echt wird es, sobald die App mit viem signiert (siehe FRONTEND.md).
export const ONBOARDED_KEY = 'gw-onboarded'

const DEMO_WORDS = 'anker birke dach eiche feder garten hafen insel jacke kerze lampe mantel nebel ofen palme quelle rabe sattel tanne ufer vogel wolke zebra brunnen'.split(' ')
const pick12 = () => { const r = crypto.getRandomValues(new Uint32Array(DEMO_WORDS.length)); return [...DEMO_WORDS].sort((a, b) => r[DEMO_WORDS.indexOf(a)] - r[DEMO_WORDS.indexOf(b)]).slice(0, 12) }

type Step = 'welcome' | 'words' | 'check' | 'restore' | 'password' | 'guardian' | 'creating'

const btn = 'min-h-12 w-full rounded-[14px] px-5 text-[15px] font-semibold active:scale-[0.97] transition-[scale] disabled:opacity-50'
const input = 'h-12 w-full rounded-[14px] border border-line bg-surface px-3.5 text-[15px] placeholder:text-muted-2 aria-[invalid=true]:border-clay'

export function OnboardingScreen({ onDone }: { onDone: () => void }) {
  const [step, setStep] = useState<Step>('welcome')
  const [restore, setRestore] = useState(false)
  const [words] = useState(pick12)
  const [quiz] = useState(() => [2, 8]) // Wort 3 und 9
  const [answers, setAnswers] = useState(['', ''])
  const [phrase, setPhrase] = useState('')
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [err, setErr] = useState('')
  const [progress, setProgress] = useState(0)

  const go = (s: Step) => { setErr(''); setStep(s); window.scrollTo(0, 0) }

  const creatingSteps = ['Schlüssel wird im Gerät erzeugt', 'Safe auf Avalanche Fuji wird erstellt', 'Wächter wird als zweiter Owner eingetragen', 'Notausgang (7 Tage) wird aktiviert']
  useEffect(() => {
    if (step !== 'creating') return
    if (progress >= creatingSteps.length) {
      localStorage.setItem(ONBOARDED_KEY, '1')
      const t = setTimeout(onDone, 600)
      return () => clearTimeout(t)
    }
    const t = setTimeout(() => setProgress((p) => p + 1), 800)
    return () => clearTimeout(t)
  }, [step, progress, onDone, creatingSteps.length])

  function check(e: FormEvent) {
    e.preventDefault()
    const ok = quiz.every((i, k) => answers[k].trim().toLowerCase() === words[i])
    if (ok) go('password')
    else setErr('Ein Wort stimmt nicht. Schau noch einmal nach.')
  }
  function checkRestore(e: FormEvent) {
    e.preventDefault()
    if (phrase.trim().split(/\s+/).length === 12) go('password')
    else setErr('Bitte genau 12 Wörter eingeben, getrennt mit Leerzeichen.')
  }
  function checkPw(e: FormEvent) {
    e.preventDefault()
    if (pw.length < 8) return setErr('Mindestens 8 Zeichen.')
    if (pw !== pw2) return setErr('Die Passwörter sind nicht gleich.')
    setPw(''); setPw2('') // nur im Speicher, nie in localStorage
    go('guardian')
  }

  const stepNo = { welcome: 0, words: 1, restore: 1, check: 2, password: 3, guardian: 4, creating: 4 }[step]

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col gap-6 bg-jet px-5 pb-[max(env(safe-area-inset-bottom),24px)] pt-8">
      <div className="flex items-center justify-between">
        <Logo />
        {step !== 'welcome' && step !== 'creating' && <span className="text-xs text-muted-2">Schritt {stepNo} von 4</span>}
      </div>

      {step === 'welcome' && (
        <>
          <div className="flex flex-1 flex-col justify-center gap-4">
            <h1 className="font-display text-4xl font-semibold leading-tight">Dein Geld. Dein Agent. Ein Wächter, der aufpasst.</h1>
            <p className="text-[15px] text-muted-2">
              Eine Wallet, die nur dir gehört. Jede Zahlung prüft ein Wächter-Agent, bevor sie rausgeht. Auch die deines Einkaufs-Agents.
            </p>
          </div>
          <div className="flex flex-col gap-3">
            <button onClick={() => { setRestore(false); go('words') }} className={`${btn} bg-lavender text-jet`}>Neue Wallet erstellen</button>
            <button onClick={() => { setRestore(true); go('restore') }} className={`${btn} bg-surface`}>Ich habe schon eine Wallet</button>
            <p className="text-center text-xs text-muted-2">Demo auf dem Testnetz. Kein echtes Geld.</p>
          </div>
        </>
      )}

      {step === 'words' && (
        <>
          <div className="flex flex-col gap-2">
            <h1 className="font-display text-[22px] font-semibold">Deine 12 Wörter</h1>
            <p className="text-sm text-muted-2">Schreib sie auf Papier, in dieser Reihenfolge. Wer sie hat, hat deine Wallet. Wir sehen sie nie.</p>
          </div>
          <ol className="grid grid-cols-2 gap-2 rounded-2xl bg-surface p-4 font-mono text-[15px]">
            {words.map((w, i) => (
              <li key={i} className="flex gap-2 rounded-lg bg-jet px-3 py-2"><span className="w-5 text-right text-muted-2">{i + 1}</span>{w}</li>
            ))}
          </ol>
          <p className="rounded-xl bg-granite px-3.5 py-2.5 text-xs text-muted-2">Demo: Diese Wörter sind kein echter Schlüssel und werden nicht gespeichert.</p>
          <div className="mt-auto"><button onClick={() => go('check')} className={`${btn} bg-lavender text-jet`}>Ich habe sie aufgeschrieben</button></div>
        </>
      )}

      {step === 'check' && (
        <form onSubmit={check} noValidate className="flex flex-1 flex-col gap-4">
          <h1 className="font-display text-[22px] font-semibold">Kurz prüfen</h1>
          <p className="text-sm text-muted-2">Damit du sicher bist, dass du sie richtig notiert hast.</p>
          {quiz.map((i, k) => (
            <div key={i} className="flex flex-col gap-1.5">
              <label htmlFor={`q${k}`} className="text-[13px] font-semibold text-muted-2">Wort Nr. {i + 1}</label>
              <input id={`q${k}`} value={answers[k]} autoComplete="off" autoCapitalize="none" aria-invalid={!!err}
                onChange={(e) => { const a = [...answers]; a[k] = e.target.value; setAnswers(a); setErr('') }} className={`${input} font-mono`} />
            </div>
          ))}
          {err && <p role="alert" className="text-sm text-clay">{err}</p>}
          <div className="mt-auto flex flex-col gap-2">
            <button className={`${btn} bg-lavender text-jet`}>Weiter</button>
            <button type="button" onClick={() => go('words')} className="min-h-11 text-sm text-muted-2 underline">Wörter noch einmal zeigen</button>
          </div>
        </form>
      )}

      {step === 'restore' && (
        <form onSubmit={checkRestore} noValidate className="flex flex-1 flex-col gap-4">
          <h1 className="font-display text-[22px] font-semibold">Wallet wiederherstellen</h1>
          <label htmlFor="phrase" className="text-sm text-muted-2">Gib deine 12 Wörter ein, getrennt mit Leerzeichen.</label>
          <textarea id="phrase" rows={4} value={phrase} autoComplete="off" autoCapitalize="none" spellCheck={false} aria-invalid={!!err}
            onChange={(e) => { setPhrase(e.target.value); setErr('') }} className={`${input} h-auto py-3 font-mono`} />
          {err && <p role="alert" className="text-sm text-clay">{err}</p>}
          <div className="mt-auto flex flex-col gap-2">
            <button className={`${btn} bg-lavender text-jet`}>Weiter</button>
            <button type="button" onClick={() => go('welcome')} className="min-h-11 text-sm text-muted-2 underline">Zurück</button>
          </div>
        </form>
      )}

      {step === 'password' && (
        <form onSubmit={checkPw} noValidate className="flex flex-1 flex-col gap-4">
          <h1 className="font-display text-[22px] font-semibold">Passwort für dieses Gerät</h1>
          <p className="text-sm text-muted-2">Damit öffnest du die App. Es verschlüsselt deinen Schlüssel auf dem Handy und verlässt es nie.</p>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="pw" className="text-[13px] font-semibold text-muted-2">Passwort (mind. 8 Zeichen)</label>
            <input id="pw" type="password" autoComplete="new-password" value={pw} aria-invalid={!!err} onChange={(e) => { setPw(e.target.value); setErr('') }} className={input} />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="pw2" className="text-[13px] font-semibold text-muted-2">Passwort wiederholen</label>
            <input id="pw2" type="password" autoComplete="new-password" value={pw2} aria-invalid={!!err} onChange={(e) => { setPw2(e.target.value); setErr('') }} className={input} />
          </div>
          {err && <p role="alert" className="text-sm text-clay">{err}</p>}
          <div className="mt-auto"><button className={`${btn} bg-lavender text-jet`}>Weiter</button></div>
        </form>
      )}

      {step === 'guardian' && (
        <>
          <div className="flex flex-col gap-2">
            <h1 className="font-display text-[22px] font-semibold">So schützt dich der Wächter</h1>
            <p className="text-sm text-muted-2">{restore ? 'Deine Wallet' : 'Deine neue Wallet'} ist ein Safe mit zwei Schlüsseln: deinem und dem des Wächters.</p>
          </div>
          <ul className="flex flex-col gap-2 text-sm">
            {[
              ['Zwei Unterschriften', 'Ohne dich und den Wächter geht kein Cent raus. Dein Einkaufs-Agent darf nur vorschlagen.'],
              ['Grün, Gelb, Rot', 'Normale Zahlungen laufen. Ungewöhnliche fragt die App bei dir nach. Betrug wird blockiert und erklärt.'],
              ['Notausgang', 'Fällt der Wächter aus, holst du dein Geld allein raus. Nach 7 Tagen Wartezeit, damit ein Dieb es nicht kann.'],
            ].map(([t, d]) => (
              <li key={t} className="flex gap-3 rounded-2xl bg-surface p-4">
                <Shield className="size-5 shrink-0 text-ok" />
                <span><strong className="block">{t}</strong><span className="text-muted-2">{d}</span></span>
              </li>
            ))}
          </ul>
          <div className="mt-auto"><button onClick={() => go('creating')} className={`${btn} bg-lavender text-jet`}>{restore ? 'Wallet verbinden' : 'Wallet erstellen'}</button></div>
        </>
      )}

      {step === 'creating' && (
        <div className="flex flex-1 flex-col justify-center gap-5" aria-live="polite">
          <h1 className="font-display text-[22px] font-semibold">{progress >= creatingSteps.length ? 'Fertig' : 'Einen Moment …'}</h1>
          <ul className="flex flex-col gap-3 text-[15px]">
            {creatingSteps.map((s, i) => (
              <li key={s} className={`flex items-center gap-3 ${i < progress ? 'text-mist' : i === progress ? 'text-lavender-soft' : 'text-muted-2/60'}`}>
                <span className={`size-2.5 rounded-full ${i < progress ? 'bg-ok' : i === progress ? 'animate-pulse bg-lavender motion-reduce:animate-none' : 'bg-line'}`} />
                {s}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
