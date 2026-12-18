import { useState, type FormEvent } from 'react'
import { Logo } from '@/components/Logo'
import { demoLogin, login, register } from '@/lib/auth'

const inputCls =
  'h-12 w-full bg-surface border border-line rounded-[14px] px-3.5 text-[15px] text-mist placeholder:text-muted-2'
const USER_RE = /^[A-Za-z0-9._-]{3,50}$/

export function LoginScreen({ onDone }: { onDone: () => void }) {
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const isReg = mode === 'register'

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    const u = username.trim()
    if (!USER_RE.test(u)) return setError('Benutzername: 3–50 Zeichen, nur Buchstaben, Zahlen, . _ -')
    if (password.length < 8 || password.length > 72) return setError('Passwort: 8–72 Zeichen')
    setError('')
    setBusy(true)
    try {
      await (isReg ? register(u, password) : login(u, password))
      onDone()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Anmeldung fehlgeschlagen')
    } finally {
      setBusy(false)
    }
  }

  const tab = (m: 'login' | 'register', label: string) => (
    <button
      type="button"
      aria-pressed={mode === m}
      onClick={() => { setMode(m); setError('') }}
      className={`min-h-11 flex-1 rounded-[14px] text-[14px] font-semibold ${mode === m ? 'bg-surface text-lavender-soft' : 'text-muted-2'}`}
    >
      {label}
    </button>
  )

  return (
    <div className="flex min-h-dvh items-center justify-center bg-jet px-5 py-8">
      <div className="flex w-full max-w-sm flex-col gap-6">
        <a href="#" aria-label="Zur Startseite"><Logo /></a>
        <div className="flex gap-1">{tab('login', 'Anmelden')}{tab('register', 'Registrieren')}</div>

        <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="login-user" className="text-[13px] font-semibold text-muted-2">Benutzername</label>
            <input id="login-user" value={username} onChange={(e) => setUsername(e.target.value)}
              autoComplete="username" autoCapitalize="none" spellCheck={false} className={inputCls} />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="login-pw" className="text-[13px] font-semibold text-muted-2">Passwort</label>
            <input id="login-pw" type="password" value={password} onChange={(e) => setPassword(e.target.value)}
              autoComplete={isReg ? 'new-password' : 'current-password'} className={inputCls} />
          </div>

          {error && <p role="alert" className="rounded-[14px] bg-plum px-3.5 py-3 text-[13px]">{error}</p>}

          <div className="flex flex-col gap-2.5 lg:flex-row">
            <button type="submit" disabled={busy}
              className="min-h-12 w-full rounded-[18px] bg-lavender-soft px-4 text-[15px] font-semibold text-jet disabled:opacity-60 active:scale-[0.99] transition-[scale]">
              {busy ? 'Bitte warten…' : isReg ? 'Registrieren' : 'Anmelden'}
            </button>
            <button type="button" onClick={() => { demoLogin(); onDone() }}
              className="min-h-12 w-full whitespace-nowrap rounded-[18px] border border-line px-4 text-[15px] font-semibold text-mist active:scale-[0.99] transition-[scale]">
              Demo ohne Login
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
