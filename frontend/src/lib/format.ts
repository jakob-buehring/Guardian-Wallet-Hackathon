import type { Proposal } from '@/mocks/proposals'

// Platzhalter-Kurs. Später live holen.
const USDC_TO_EUR = 0.925

export function usdc(amount: string | number) {
  return `${Number(amount).toLocaleString('de-AT', { maximumFractionDigits: 2 })} USDC`
}
export function eur(amount: string | number) {
  return `≈ ${(Number(amount) * USDC_TO_EUR).toLocaleString('de-AT', { style: 'currency', currency: 'EUR' })}`
}
export function shortAddr(a: string) {
  return `${a.slice(0, 6)}…${a.slice(-4)}`
}

// Die Wallet-API speichert Signaturen nach Adresse; wer signiert hat, steht im Verlauf (action "sign").
export function hasSigned(p: Proposal, role: 'human' | 'guardian') {
  return p.history.some((h) => h.actor === role && h.action === 'sign')
}
