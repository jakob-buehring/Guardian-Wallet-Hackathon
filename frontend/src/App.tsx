import { useEffect, useReducer, useRef, useState } from 'react'
import { useWallet } from '@/hooks/useWallet'
import { USE_MOCKS } from '@/lib/api'
import { HomeScreen } from '@/screens/HomeScreen'
import { AgentScreen } from '@/screens/AgentScreen'
import { ActivityScreen } from '@/screens/ActivityScreen'
import { SendScreen } from '@/screens/SendScreen'
import { ProposalScreen } from '@/screens/ProposalScreen'
import { ShopScreen } from '@/screens/ShopScreen'
import { ReceiveScreen } from '@/screens/ReceiveScreen'
import { EmergencyScreen } from '@/screens/EmergencyScreen'
import { OnboardingScreen, ONBOARDED_KEY } from '@/screens/OnboardingScreen'
import { ScenarioSwitch } from '@/components/ScenarioSwitch'
import { LandingPage } from '@/screens/LandingPage'
import { LegalPage } from '@/screens/LegalPage'
import { Cart, Home, List, SendIcon, Shield } from '@/components/Icons'
import { WheelNav } from '@/components/WheelNav'
import { Logo } from '@/components/Logo'
import { LoginScreen } from '@/screens/LoginScreen'
import { getSession, logout } from '@/lib/auth'
import { hasSigned, shortAddr, usdc } from '@/lib/format'

type Tab = 'home' | 'agent' | 'activity' | 'send' | 'receive' | 'emergency'

// #/app = Wallet-App, sonst die Erklär-Website.
function useRoute() {
  const [hash, setHash] = useState(window.location.hash)
  useEffect(() => {
    const on = () => setHash(window.location.hash)
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  if (hash.startsWith('#/start')) return 'start'
  if (hash.startsWith('#/app')) return localStorage.getItem(ONBOARDED_KEY) ? 'app' : 'start'
  if (hash.startsWith('#/shop')) return 'shop'
  if (hash.startsWith('#/impressum')) return 'impressum'
  if (hash.startsWith('#/datenschutz')) return 'datenschutz'
  return 'landing'
}

export default function App() {
  const route = useRoute()
  const [, rerender] = useReducer((n: number) => n + 1, 0)
  if (route === 'start') return <OnboardingScreen onDone={() => { window.location.hash = '#/app'; rerender() }} />
  if (route === 'shop') return <ShopScreen />
  if (route === 'impressum' || route === 'datenschutz') return <LegalPage kind={route} />
  if (route === 'landing') return <LandingPage onStart={() => { window.location.hash = '#/app'; window.scrollTo(0, 0) }} />
  if (!getSession()) return <LoginScreen onDone={rerender} />
  return <WalletApp onLogout={() => { logout(); rerender() }} />
}

function WalletApp({ onLogout }: { onLogout: () => void }) {
  const demo = getSession()?.demo
  const logoutBtn = (
    <span className="flex items-center gap-2">
      {demo && <span className="text-[11px] text-muted-2">Demo</span>}
      <button onClick={onLogout} className="min-h-11 px-1 text-[13px] text-muted-2 underline-offset-2 hover:underline">Abmelden</button>
    </span>
  )
  const [tab, setTab] = useState<Tab>('home')
  const [openId, setOpenId] = useState<string | null>(null)
  const { safe, proposals, error } = useWallet()
  const openProposal = proposals.find((p) => p.id === openId)

  // Agent will zahlen + Wächter hat geprüft (nicht rot) → Popup einmal von selbst öffnen
  const autoOpened = useRef(new Set<string>())
  useEffect(() => {
    if (openId) return
    const next = proposals.find((p) =>
      p.proposer === 'shopper' && p.status === 'pending' && p.guardian && p.guardian.verdict !== 'red' &&
      !hasSigned(p, 'human') && !autoOpened.current.has(p.id))
    if (next) {
      autoOpened.current.add(next.id)
      setOpenId(next.id)
    }
  }, [proposals, openId])

  const tabs = [
    { id: 'home' as const, label: 'Wallet', icon: Home },
    { id: 'agent' as const, label: 'Agent', icon: Cart },
    { id: 'activity' as const, label: 'Aktivität', icon: List },
  ]
  const wheelItems = [...tabs, { id: 'send' as const, label: 'Senden', icon: SendIcon }]

  return (
    <div className="min-h-dvh bg-jet lg:grid lg:grid-cols-[300px_minmax(0,1fr)]">
      {/* Desktop: linke Spalte mit Scrollrad */}
      <aside className="sticky top-0 hidden h-dvh flex-col gap-8 border-r border-surface px-6 py-8 lg:flex">
        <a href="#" aria-label="Zur Startseite"><Logo /></a>
        <WheelNav items={wheelItems} active={tab} onChange={setTab} />
        <div className="flex-1" />
        <div className="rounded-2xl bg-surface p-4 text-sm">
          <div className="flex items-center gap-2 text-ok"><Shield className="size-4" /> Wächter aktiv</div>
          <div className="mt-2 font-display text-2xl font-semibold">{safe ? usdc(safe.usdcBalance) : '…'}</div>
          <div className="text-xs text-muted-2">{safe ? shortAddr(safe.address) : ''} · Fuji</div>
        </div>
        {logoutBtn}
      </aside>

      <div className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col lg:max-w-[1100px] lg:px-10 lg:py-6">
        <div className={`flex items-center justify-between gap-3 bg-granite px-4 py-1 text-[11px] text-muted-2 lg:rounded-full ${USE_MOCKS ? '' : 'lg:hidden'}`}>
          {USE_MOCKS ? <span className="flex items-center gap-3">Demo-Daten <ScenarioSwitch /></span> : <span />}
          <span className="lg:hidden">{logoutBtn}</span>
        </div>
        {error && <div role="alert" className="bg-plum px-4 py-2 text-sm lg:mt-2 lg:rounded-xl">Wallet-API nicht erreichbar: {error}</div>}

        <main className="flex-1 overflow-y-auto overscroll-contain">
          {tab === 'home' && (
            // Desktop: Wallet links, Verlauf rechts daneben
            <div className="lg:grid lg:grid-cols-2 lg:gap-10">
              <HomeScreen safe={safe} proposals={proposals} onOpenAgent={() => setTab('agent')} onSend={() => setTab('send')} onReceive={() => setTab('receive')} onEmergency={() => setTab('emergency')} onOpenProposal={setOpenId} />
              <div className="hidden lg:block"><ActivityScreen proposals={proposals} onOpenProposal={setOpenId} /></div>
            </div>
          )}
          <div className="lg:mx-auto lg:max-w-[720px]">
            {tab === 'agent' && <AgentScreen proposals={proposals} onOpenProposal={setOpenId} />}
            {tab === 'activity' && <ActivityScreen proposals={proposals} onOpenProposal={setOpenId} />}
            {tab === 'receive' && <ReceiveScreen />}
            {tab === 'emergency' && <EmergencyScreen safe={safe} />}
            {tab === 'send' && <SendScreen onDone={() => setTab('activity')} />}
          </div>
        </main>

        {/* Handy: Tab-Leiste unten */}
        <nav aria-label="Tabs" className="sticky bottom-0 flex justify-around border-t border-surface bg-jet px-2 pb-[max(env(safe-area-inset-bottom),12px)] pt-2.5 text-[11px] lg:hidden">
          {tabs.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              aria-current={tab === id ? 'page' : undefined}
              className={`flex min-h-11 min-w-16 flex-col items-center gap-1 ${tab === id ? 'text-lavender-soft' : 'text-muted-2'}`}
            >
              <Icon className="size-[22px]" />
              {label}
            </button>
          ))}
          <span className="flex min-h-11 min-w-16 flex-col items-center gap-1 text-ok" title="Wächter aktiv">
            <Shield className="size-[22px]" />
            Wächter
          </span>
        </nav>
      </div>

      {openProposal && <ProposalScreen key={openProposal.id} proposal={openProposal} onClose={() => setOpenId(null)} />}
    </div>
  )
}
