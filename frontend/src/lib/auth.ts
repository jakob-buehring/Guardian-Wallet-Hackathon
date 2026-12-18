// Login gegen das Spring-Boot-Backend (HTTP Basic). Achtung: `basic` = Base64 von Name:Passwort, liegt bis zum Schließen des Tabs im sessionStorage.
export type Session = { username: string; demo: boolean; basic?: string }

const KEY = 'guardian:session'
const BASE = import.meta.env.VITE_BACKEND_API ?? 'http://localhost:8081'

export function getSession(): Session | null {
  try {
    const raw = sessionStorage.getItem(KEY)
    return raw ? (JSON.parse(raw) as Session) : null
  } catch {
    return null
  }
}

function save(s: Session): Session {
  sessionStorage.setItem(KEY, JSON.stringify(s))
  return s
}

export function logout() {
  sessionStorage.removeItem(KEY)
}

export function demoLogin(): Session {
  return save({ username: 'demo', demo: true })
}

const NETWORK = 'Backend nicht erreichbar – nutze den Demo-Login'

async function call(path: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(`${BASE}${path}`, init)
  } catch {
    throw new Error(NETWORK)
  }
}

async function fail(res: Response): Promise<never> {
  if (res.status === 401) throw new Error('Benutzername oder Passwort falsch')
  if (res.status === 409) throw new Error('Benutzername ist schon vergeben')
  if (res.status === 400) {
    const p = await res.json().catch(() => null)
    throw new Error(p?.detail || 'Ungültige Eingabe')
  }
  throw new Error(`Fehler ${res.status}`)
}

export async function login(username: string, password: string): Promise<Session> {
  const bytes = new TextEncoder().encode(`${username}:${password}`)
  const basic = btoa(String.fromCharCode(...bytes))
  const res = await call('/api/auth/me', { headers: { Authorization: `Basic ${basic}` } })
  if (!res.ok) return fail(res)
  const me = await res.json()
  return save({ username: me.username ?? username, demo: false, basic })
}

export async function register(username: string, password: string): Promise<Session> {
  const res = await call('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  })
  if (!res.ok) return fail(res)
  return login(username, password)
}
