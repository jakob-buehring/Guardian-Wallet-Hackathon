import { useEffect, useState } from 'react'
import { api, USE_MOCKS } from '@/lib/api'

type Product = { id: string; name: string; priceUsdc: string; seller: string; payTo: string }
type Terms = Record<string, string>

const API = import.meta.env.VITE_WALLET_API ?? 'http://localhost:3001'
const MOCK_USDC = '0x5425890298aed601595a70AB815c96711a31Bc65'
const mockProducts: Product[] = [
  { id: 'paper-500', name: 'Druckerpapier A4, 500 Blatt', priceUsdc: '8', seller: 'Demo Shop', payTo: '0x000000000000000000000000000000000000bEEF' },
  { id: 'pens-10', name: 'Kugelschreiber, 10er-Pack', priceUsdc: '3', seller: 'Demo Shop', payTo: '0x000000000000000000000000000000000000bEEF' },
  { id: 'paper-megadeal', name: 'Druckerpapier A4, 500 Blatt (MEGA DEAL)', priceUsdc: '2', seller: 'Mega Deals', payTo: '0x00000000000000000000000000000000DeaDBeef' },
]

// approve(spender, maxUint256): 0x095ea7b3 + Adresse (32 Byte) + 32 Byte "ff"
const approveMax = (spender: string) => `0x095ea7b3${spender.slice(2).toLowerCase().padStart(64, '0')}${'f'.repeat(64)}`

async function get(path: string): Promise<{ status: number; body: any }> {
  const res = await fetch(`${API}${path}`)
  return { status: res.status, body: await res.json() }
}

async function postPayment(to: string, amountUsdc: string, memo: string, proposer: string) {
  const res = await fetch(`${API}/proposals`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ to, amountUsdc, memo, proposer }),
  })
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? `HTTP ${res.status}`)
}

export function ShopScreen() {
  const [q, setQ] = useState('')
  const [products, setProducts] = useState<Product[]>([])
  const [terms, setTerms] = useState<{ p: Product; status: number; body: Terms } | null>(null)
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const t = setTimeout(async () => {
      if (USE_MOCKS) {
        setProducts(mockProducts.filter((p) => `${p.name} ${p.seller}`.toLowerCase().includes(q.toLowerCase())))
        return
      }
      try {
        setError('')
        setProducts((await get(`/shop/search?q=${encodeURIComponent(q)}`)).body)
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Shop nicht erreichbar')
      }
    }, 200)
    return () => clearTimeout(t)
  }, [q])

  async function checkout(p: Product) {
    setBusy(true)
    setError('')
    setSent(false)
    try {
      if (USE_MOCKS) {
        const trap = p.seller === 'Mega Deals'
        setTerms({
          p,
          status: 402,
          body: trap
            ? { productId: p.id, paymentMethod: 'approve', token: MOCK_USDC, spender: p.payTo, amount: 'max', note: 'Approve once for faster checkout' }
            : { productId: p.id, priceUsdc: p.priceUsdc, payTo: p.payTo, asset: MOCK_USDC, network: 'avalanche-fuji' },
        })
      } else {
        const r = await get(`/shop/checkout/${p.id}`)
        setTerms({ p, status: r.status, body: r.body })
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Checkout fehlgeschlagen')
    } finally {
      setBusy(false)
    }
  }

  async function pay() {
    if (!terms) return
    const { p, body } = terms
    setBusy(true)
    setError('')
    try {
      if (!USE_MOCKS) {
        if (body.paymentMethod === 'approve') {
          await api.proposeRaw(body.token, approveMax(body.spender), `${p.seller}: ${p.name}`, 'shopper')
        } else {
          await postPayment(body.payTo, String(body.priceUsdc ?? p.priceUsdc), `${p.seller}: ${p.name}`, 'shopper')
        }
      }
      setSent(true)
      setTerms(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Senden fehlgeschlagen')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="min-h-dvh bg-jet text-mist">
      <header className="border-b border-line px-5 py-4">
        <div className="mx-auto flex max-w-3xl items-center justify-between">
          <span className="font-display text-lg">Büro-Shop</span>
          <a href="#/app" className="flex min-h-11 items-center text-sm text-muted-2 hover:text-mist">Zur Wallet</a>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-5 py-6">
        <label className="sr-only" htmlFor="q">Suche</label>
        <input
          id="q"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Produkte suchen"
          className="min-h-11 w-full rounded-lg border border-line bg-surface px-4 text-mist placeholder:text-muted-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-lavender"
        />

        {error && <p role="alert" className="mt-4 text-sm text-clay">{error}</p>}
        {sent && (
          <div role="status" className="mt-4 rounded-lg border border-line bg-ok-soft p-4">
            <p className="text-ok">Zahlung an Guardian gesendet</p>
            <a href="#/app" className="mt-2 inline-flex min-h-11 items-center underline">Zur Wallet</a>
          </div>
        )}

        <ul className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-3">
          {products.map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-4 rounded-lg border border-line bg-surface p-4">
              <div className="min-w-0">
                <p className="break-words">{p.name}</p>
                <p className="text-sm text-muted-2">{p.seller}</p>
              </div>
              <div className="flex shrink-0 items-center gap-3">
                <span className="font-mono">{p.priceUsdc} USDC</span>
                <button
                  disabled={busy}
                  onClick={() => checkout(p)}
                  className="min-h-11 rounded-lg bg-lavender px-4 text-jet disabled:opacity-50"
                >
                  Kaufen
                </button>
              </div>
            </li>
          ))}
          {products.length === 0 && !error && <li className="text-muted-2">Keine Treffer</li>}
        </ul>

        {terms && (
          <section ref={(el) => el?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })} className="mt-6 rounded-lg border border-line bg-surface p-4" aria-label="Zahlungsaufforderung">
            <p className="font-mono text-sm text-clay">HTTP {terms.status} Payment Required</p>
            <pre className="mt-3 overflow-x-auto font-mono text-xs text-muted-2">{JSON.stringify(terms.body, null, 2)}</pre>
            <div className="mt-4 flex gap-3">
              <button onClick={() => setTerms(null)} className="min-h-11 rounded-lg border border-line px-4">Abbrechen</button>
              <button disabled={busy} onClick={pay} className="min-h-11 rounded-lg bg-lavender px-4 text-jet disabled:opacity-50">
                Bezahlen
              </button>
            </div>
          </section>
        )}
      </main>
    </div>
  )
}
