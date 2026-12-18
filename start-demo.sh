#!/usr/bin/env bash
# Startet die Guardian-Wallet-Demo: Wallet-API (:3001), Frontend im Echtmodus (:5173), optional Backend (:8081).
# Aufruf: ./start-demo.sh [--reset] [--backend]
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
LOGDIR="${TMPDIR:-/tmp}/guardian-demo"
RESET=0
BACKEND=0

for arg in "$@"; do
  case "$arg" in
    --reset) RESET=1 ;;
    --backend) BACKEND=1 ;;
    -h|--help)
      echo "Aufruf: ./start-demo.sh [--reset] [--backend]"
      echo "  --reset    Demo-Zustand loeschen (wallet/data/proposals.json, wallet/data/orders.json)"
      echo "  --backend  zusaetzlich das Spring-Boot-Backend auf :8081 starten (optional)"
      exit 0 ;;
    *) echo "Unbekannte Option: $arg (siehe --help)" >&2; exit 2 ;;
  esac
done

fail() { echo "FEHLER: $*" >&2; exit 1; }

# --- Pruefungen (nur Existenz, der Inhalt der .env wird nie gelesen) ---
[ -f "$ROOT/.env" ] || fail ".env im Repo-Root fehlt (Test-Keys, nie committen)."
command -v node >/dev/null 2>&1 || fail "node nicht gefunden."
[ -d "$ROOT/wallet/node_modules" ] || fail "wallet/node_modules fehlt: cd wallet && npm install"
[ -d "$ROOT/frontend/node_modules" ] || fail "frontend/node_modules fehlt: cd frontend && npm install"
if ! command -v grok >/dev/null 2>&1; then
  echo "WARNUNG: grok-CLI nicht gefunden. Der Waechter laeuft dann regelbasiert;" >&2
  echo "         der Einkaufs-Agent hat nur im Gutschein-Modus einen Regel-Fallback." >&2
fi
if [ "$BACKEND" = 1 ]; then
  command -v java >/dev/null 2>&1 || fail "java nicht gefunden (fuer --backend wird JDK 25 gebraucht)."
fi

# --- Reset: nur Zustandsdateien, nie Stammdaten (shop/catalog/giftcards/blocklist/shops.json) ---
if [ "$RESET" = 1 ]; then
  rm -f "$ROOT/wallet/data/proposals.json" "$ROOT/wallet/data/orders.json"
  echo "Demo-Zustand geloescht (proposals.json, orders.json)."
fi

mkdir -p "$LOGDIR"
PIDS=()

cleanup() {
  trap - INT TERM EXIT
  echo
  echo "Beende Demo ..."
  for pid in ${PIDS[@]+"${PIDS[@]}"}; do # leeres Array unter set -u (Bash 3.2 auf macOS)
    # Prozessgruppe beenden (npm startet Kindprozesse), sonst nur den Prozess selbst
    kill -- "-$pid" 2>/dev/null || kill "$pid" 2>/dev/null || true
  done
  wait 2>/dev/null || true
}
trap cleanup INT TERM EXIT

start() { # start <name> <verzeichnis> <befehl...>
  local name="$1" dir="$2"; shift 2
  if command -v setsid >/dev/null 2>&1; then # Linux: eigene Prozessgruppe, sauber beendbar
    (cd "$dir" && exec setsid "$@" >"$LOGDIR/$name.log" 2>&1) &
  else # macOS hat kein setsid
    (cd "$dir" && exec "$@" >"$LOGDIR/$name.log" 2>&1) &
  fi
  PIDS+=("$!")
}

# --- Backend (optional) ---
if [ "$BACKEND" = 1 ]; then
  if [ ! -f "$ROOT/backend/target/guardian-0.0.1-SNAPSHOT.jar" ]; then
    echo "Baue Backend-Jar ..."
    (cd "$ROOT/backend" && ./mvnw -q package -DskipTests) >"$LOGDIR/backend-build.log" 2>&1 \
      || fail "Backend-Build fehlgeschlagen, siehe $LOGDIR/backend-build.log"
  fi
  start backend "$ROOT/backend" java -jar target/guardian-0.0.1-SNAPSHOT.jar --spring.profiles.active=h2
fi

# --- Wallet-API ---
start wallet "$ROOT/wallet" npm run api
echo -n "Warte auf Wallet-API (http://127.0.0.1:3001/health) "
ready=0
for _ in $(seq 1 60); do
  if curl -fsS -o /dev/null http://127.0.0.1:3001/health 2>/dev/null; then ready=1; break; fi
  if ! kill -0 "${PIDS[${#PIDS[@]}-1]}" 2>/dev/null; then break; fi
  echo -n "."; sleep 1
done
echo
[ "$ready" = 1 ] || fail "Wallet-API nicht erreichbar, siehe $LOGDIR/wallet.log"

# --- Frontend (Echtmodus) ---
start frontend "$ROOT/frontend" npm run dev:live

echo
echo "=============================================="
echo " Guardian Wallet Demo laeuft"
echo "=============================================="
echo " App:               http://localhost:5173/#/app"
echo " Shop (Mega Deals): http://localhost:5173/#/shop"
echo " Wallet-Dashboard:  http://127.0.0.1:3001"
if [ "$BACKEND" = 1 ]; then
  echo " Backend:           http://localhost:8081  (Login demo / Demo-1234)"
fi
echo " Extension:         chrome://extensions > Entwicklermodus > Entpackt laden > $ROOT/extension"
echo " Logs:              $LOGDIR/*.log"
echo " Beenden:           Strg+C"
echo "=============================================="

wait
