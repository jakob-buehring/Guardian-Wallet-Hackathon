# Guardian Wallet – Frontend (`frontend/`)

React + Vite + TypeScript + Tailwind v4 + shadcn/ui. Dark Mode ist Standard (Beamer).

## Start (einmal, im VS-Code-Terminal)

```bash
cd frontend
npm install
npx shadcn@latest add button card dialog badge scroll-area
npm run dev
```

Dann http://localhost:5173 öffnen.

## Wo was liegt

- `src/mocks/events.ts` – Mock-Events + Typ `AgentEvent`. Das Backend soll genau diese Form schicken.
- `src/components/ui/` – shadcn-Komponenten (kommen mit `npx shadcn add …`).
- `src/lib/utils.ts` – `cn()` Helper.
- Import-Alias: `@/` = `src/`.
