# Design – Guardian Wallet

Design-Canvas (Hero, App-Screens Home / Agent / Rückfrage / Blockiert / Freigabe): https://claude.ai/artifact/LdnJbc9HWuQh3MKjLJcEe6
Umgesetzt im Code: `frontend/` (Landing `#`, App `#/app`).

## Slogan
Private. Autonomous. Mobile. — *The future of money has arrived.*

## Farben (Tailwind-Tokens in `frontend/src/index.css`)
| Token | Hex | Rolle |
|---|---|---|
| `jet` | #1E3231 | Hintergrund, Text auf hell |
| `surface` | #2A413A | Karten |
| `granite` | #3A4F41 | Flächen, Platzhalter |
| `line` | #4E6656 | Linien, Ränder |
| `lavender` | #A663CC | Agent, Akzent |
| `lavender-soft` | #C49ADE | Haupt-Button (lesbarer Kontrast) |
| `plum` | #753742 | Rot / Blockiert |
| `clay` | #AA5042 | Gelb / Rückfrage |
| `ok` / `ok-soft` | #9DD9B0 / #DCEFE2 | Grün / Freigegeben |
| `mist` | #F4EEF6 | Text auf dunkel |
| Logo-Grün | #4CB782 | nur Logo |

## Typo
Space Grotesk (Display), Inter (Text), JetBrains Mono (Tool-Calls), Instrument Serif italic (Slogan-Zeile), Montserrat (nur Logo-Schriftzug).

## Logo
Grünes Hexagon + weißes Hexagon-G (Variante B). Code: `frontend/src/components/Logo.tsx`, Favicon `frontend/public/favicon.svg`.

## Regeln
- Beträge: USDC groß, `≈ €` klein darunter.
- Urteil nie nur über Farbe: Icon + Wort (Freigegeben / Rückfrage / Blockiert).
- Agent-Freigabe: Vollbild-Popup, links Ablehnen, rechts Freigeben.
- Handy: Tabs unten. Laptop: Liste links mit gleitender Markierung.
- Landing: Intro (Wörter steigen auf Schwarz hoch), Hero Vollbild, beim ersten Scrollen zieht der Rahmen ein (120 px), bleibt dann.
- Zielgruppe: Krypto-Einsteiger. Gefühl: „Ich hab's im Griff, nichts kann passieren.“
