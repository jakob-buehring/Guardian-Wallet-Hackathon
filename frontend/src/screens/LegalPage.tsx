import { Logo } from '@/components/Logo'

// Platzhalter. Finale Texte: WKO-Vorlagen oder Anwalt. [ECKIGE KLAMMERN] ersetzen.
export function LegalPage({ kind }: { kind: 'impressum' | 'datenschutz' }) {
  return (
    <div className="min-h-dvh bg-jet px-5 py-10 sm:px-10">
      <div className="mx-auto max-w-[720px]">
        <a href="#" aria-label="Zur Startseite"><Logo /></a>
        {kind === 'impressum' ? (
          <article className="mt-12 flex flex-col gap-4 leading-relaxed text-[#DCE3DE]">
            <h1 className="font-display text-4xl font-semibold text-mist">Impressum</h1>
            <p>Informationen nach § 5 E-Commerce-Gesetz und Offenlegung nach § 25 Mediengesetz.</p>
            <p>[NAME / FIRMA]<br />[STRASSE NR]<br />[PLZ] Wien, Österreich</p>
            <p>E-Mail: [EMAIL]</p>
            <p>[FIRMENBUCHNUMMER, FIRMENBUCHGERICHT, UID – falls vorhanden]</p>
            <p>Grundlegende Richtung: Information über das Projekt Guardian Wallet (Hackathon-Prototyp).</p>
          </article>
        ) : (
          <article className="mt-12 flex flex-col gap-4 leading-relaxed text-[#DCE3DE]">
            <h1 className="font-display text-4xl font-semibold text-mist">Datenschutz</h1>
            <p>Verantwortlich: [NAME], [EMAIL].</p>
            <p>Diese Demo speichert keine persönlichen Daten in einer Datenbank. Beim Aufruf verarbeitet der Hosting-Server technisch nötige Daten (z. B. IP-Adresse) für die Auslieferung der Seite.</p>
            <p>Eingebundene Dienste: [HOSTING], Avalanche-RPC (öffentliche Blockchain-Abfragen), [WEITERE – im Netzwerk-Tab prüfen].</p>
            <p>Blockchain-Transaktionen sind öffentlich und dauerhaft einsehbar.</p>
            <p>Deine Rechte: Auskunft, Berichtigung, Löschung, Einschränkung, Widerspruch. Beschwerde bei der Datenschutzbehörde (dsb.gv.at).</p>
          </article>
        )}
      </div>
    </div>
  )
}
