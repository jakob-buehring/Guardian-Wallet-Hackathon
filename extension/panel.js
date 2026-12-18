// Guardian Wallet side panel. Talks only to the local wallet API; it holds no keys.
// Everything from the API is rendered with textContent (agent text is untrusted).
// ?api= only for previewing the panel as a normal web page during development.
const API = new URLSearchParams(location.search).get("api") || "http://127.0.0.1:3001";
const SNOWTRACE = "https://testnet.snowtrace.io/tx/";

const $ = (id) => document.getElementById(id);
const state = {
  since: undefined,
  startedAt: null, // ISO time of the last "Find it"
  item: "",
  guardianStarted: new Set(),
  revealed: new Set(),
  busyId: null,
  focusId: null, // the proposal you acted on: keep showing its result
  error: "",
  proposals: [],
  orders: [],
  safe: null,
  lastKey: "",
};

// Tiny DOM helper: h("div", { class: "x", onclick }, "text", child)
function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "class") el.className = v;
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const c of children.flat()) if (c !== null && c !== undefined && c !== false) el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  return el;
}

function svg(path) {
  const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  s.setAttribute("viewBox", "0 0 24 24");
  s.setAttribute("fill", "none");
  s.setAttribute("stroke", "currentColor");
  s.setAttribute("stroke-width", "2");
  s.setAttribute("stroke-linecap", "round");
  s.setAttribute("stroke-linejoin", "round");
  s.setAttribute("aria-hidden", "true");
  for (const d of path) {
    const p = document.createElementNS("http://www.w3.org/2000/svg", "path");
    p.setAttribute("d", d);
    s.append(p);
  }
  return s;
}
const ICON = {
  check: ["M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z", "M9 12l2 2 4-4"],
  ask: ["M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z", "M12 8v4", "M12 16h.01"],
  block: ["M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z", "M9.5 9.5l5 5", "M14.5 9.5l-5 5"],
};

async function api(method, path, body) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: body ? { "content-type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error((data && data.error) || `HTTP ${res.status}`);
  return data;
}

const short = (a) => (a ? `${a.slice(0, 6)}...${a.slice(-4)}` : "");
const usdc = (n) => {
  const x = Number(n);
  return Number.isFinite(x) ? x.toLocaleString("en-US", { minimumFractionDigits: x % 1 ? 2 : 0, maximumFractionDigits: 2 }) : "--";
};
const signedBy = (p, actor) => p.history.some((x) => x.actor === actor && x.action === "sign");
const orderOf = (p) => state.orders.find((o) => o.proposalId === p.id);

// ---------- polling ----------
async function pollSafe() {
  try {
    state.safe = await api("GET", "/safe");
    $("balance").textContent = usdc(state.safe.usdcBalance);
    $("addr").textContent = short(state.safe.address);
    $("owners").textContent = `You + Guardian, ${state.safe.threshold} of ${state.safe.owners.length}`;
  } catch {
    /* shown by the main poll */
  }
}

async function poll() {
  try {
    const [proposals, orders, events] = await Promise.all([
      api("GET", "/proposals"),
      api("GET", "/giftcards/orders"),
      api("GET", state.since === undefined ? "/events" : `/events?since=${state.since}`),
    ]);
    state.proposals = proposals.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    state.orders = orders;
    setOnline(true);
    addEvents(events);
    await driveGuardian();
    render();
  } catch {
    setOnline(false);
  }
}

function setOnline(on) {
  $("offline").hidden = on;
  $("net").classList.toggle("down", !on);
  $("go").disabled = !on || flowRunning();
}

// ---------- the purchase flow ----------
function current() {
  if (state.focusId) {
    const f = state.proposals.find((p) => p.id === state.focusId);
    if (f) return f;
  }
  if (state.startedAt) {
    const mine = state.proposals.find((p) => p.createdAt >= state.startedAt);
    if (mine) return mine;
    return null;
  }
  // Nothing started here: show a payment that waits for the human (started from the app or the demo script).
  // Also a fresh shopper proposal that nobody reviewed yet (for example after the panel was closed during a run).
  const fresh = (p) => Date.now() - Date.parse(p.createdAt) < 10 * 60 * 1000;
  return state.proposals.find((p) => p.status === "pending" && !signedBy(p, "human") && (p.guardian ? p.guardian.verdict !== "red" : p.proposer === "shopper" && fresh(p))) || null;
}

function flowRunning() {
  const p = current();
  if (state.startedAt && !p) return true;
  return !!p && p.status === "pending";
}

// The Guardian reviews every new proposal from our flow exactly once.
async function driveGuardian() {
  const p = current();
  if (!p || p.proposer !== "shopper" || p.status !== "pending" || p.guardian || state.guardianStarted.has(p.id)) return;
  state.guardianStarted.add(p.id);
  try {
    await api("POST", `/agents/guardian/${p.id}`);
  } catch (e) {
    state.error = `Guardian could not start: ${e.message}`;
  }
}

async function findIt(e) {
  e.preventDefault();
  const item = $("item").value.trim();
  const budget = Math.max(1, Math.min(100, Number($("budget").value) || 20));
  if (!item) return;
  state.error = "";
  state.item = item;
  state.focusId = null;
  state.startedAt = new Date(Date.now() - 2000).toISOString();
  render();
  try {
    await api("POST", "/agents/shopper", { task: `Buy ${item} with a gift card, max ${budget} USDC`, mode: "giftcard" });
  } catch (err) {
    state.error = err.message;
    state.startedAt = null;
  }
  render();
}

async function approve(p) {
  state.focusId = p.id;
  state.busyId = p.id;
  state.error = "";
  render();
  try {
    if (!signedBy(p, "human")) await api("POST", `/proposals/${p.id}/sign`, { role: "human" });
    let fresh = await api("GET", `/proposals/${p.id}`);
    // Yellow: the Guardian signs only now that you confirmed. The wallet refuses this for red.
    if (!signedBy(fresh, "guardian")) await api("POST", `/proposals/${p.id}/guardian-approve`);
    await api("POST", `/proposals/${p.id}/execute`);
    pollSafe();
  } catch (err) {
    state.error = err.message;
  } finally {
    state.busyId = null;
    try { globalThis.chrome?.runtime?.sendMessage?.("badge")?.catch?.(() => {}); } catch { /* not running as extension */ }
    await poll();
  }
}

async function cancel(p) {
  state.focusId = p.id;
  state.busyId = p.id;
  render();
  try {
    await api("POST", `/proposals/${p.id}/reject`, { reason: "Cancelled by you", actor: "human" });
  } catch (err) {
    state.error = err.message;
  } finally {
    state.busyId = null;
    await poll();
  }
}

function reset() {
  state.startedAt = null;
  state.focusId = null;
  state.error = "";
  state.item = "";
  $("item").value = "";
  render();
  $("item").focus();
}

// ---------- rendering ----------
function render() {
  const p = current();
  const o = p && orderOf(p);
  const key = JSON.stringify([state.startedAt, state.busyId, state.error, p && [p.id, p.status, p.guardian, p.history.length], o && [o.status, o.code], [...state.revealed]]);
  $("go").disabled = $("offline").hidden === false || flowRunning();
  renderActivity();
  if (key === state.lastKey) return;
  state.lastKey = key;
  $("flow").replaceChildren(...flowCards(p, o));
}

function flowCards(p, o) {
  const cards = [];
  if (state.startedAt && !p) {
    const waited = (Date.now() - Date.parse(state.startedAt)) / 1000;
    cards.push(
      h("div", { class: "card" },
        h("div", { class: "status-line" }, h("span", { class: "spinner" }), `Looking for "${state.item}"...`),
        h("p", { class: "sub", style: "margin:8px 0 0" },
          waited > 150 ? "This takes longer than usual. Check the live feed, or start again." : "The shopping agent searches the shops and picks the closest gift card."),
        waited > 150 ? h("button", { class: "ghost", style: "margin-top:10px;width:100%", onclick: reset }, "Start again") : null),
    );
  }
  if (p) cards.push(proposalCard(p, o));
  if (state.error) cards.push(h("div", { class: "card", style: "border-color:var(--clay)" }, h("b", {}, "Something went wrong. "), state.error));
  return cards;
}

function details(p, o) {
  const rows = o
    ? [
        ["Item", o.product],
        ["Shop", o.shop],
        ["Price", `${usdc(o.productPriceUsdc)} USDC`],
        ["Gift card", `${o.shop} ${usdc(o.cardValueUsdc)} USDC`],
        ["Card store", o.store],
      ]
    : [
        ["What", p.memo || (p.kind === "raw" ? "Contract call" : "Payment")],
        ["To", short(p.to)],
      ];
  const total = o ? o.costUsdc : p.amountUsdc;
  return h("dl", { class: "rows" },
    rows.map(([k, v]) => h("div", { class: "row" }, h("dt", {}, k), h("dd", {}, v))),
    p.kind === "raw"
      ? h("div", { class: "row total" }, h("dt", {}, "You pay"), h("dd", {}, "Unlimited token access"))
      : h("div", { class: "row total" }, h("dt", {}, "You pay"), h("dd", {}, `${usdc(total)} USDC`)));
}

function verdictBox(p) {
  const g = p.guardian;
  if (!g) {
    return h("div", { class: "verdict checking" }, h("span", { class: "spinner" }),
      h("div", {}, h("b", {}, "Guardian is checking"), "Decoding the payment, checking the store, running a dry run."));
  }
  const map = {
    green: [ICON.check, "Approved by the Guardian"],
    yellow: [ICON.ask, "The Guardian asks you"],
    red: [ICON.block, "Blocked by the Guardian"],
  };
  const [icon, title] = map[g.verdict];
  return h("div", { class: `verdict ${g.verdict}` }, svg(icon),
    h("div", {}, h("b", {}, title), h("ul", {}, g.reasons.map((r) => h("li", {}, r)))));
}

function proposalCard(p, o) {
  const busy = state.busyId === p.id;
  const red = p.guardian && p.guardian.verdict === "red";

  if (p.status === "executed") {
    const revealed = state.revealed.has(p.id);
    return h("div", { class: "card done" },
      h("h3", {}, o ? "Order delivered" : "Payment sent"),
      h("p", { class: "sub" }, o ? `${o.product} from ${o.shop}` : p.memo),
      o && o.code
        ? h("div", { class: "giftcard" },
            h("div", { class: "gc-top" }, h("span", {}, `${o.shop} gift card`), h("span", {}, o.store)),
            h("div", { class: "gc-value" }, `${usdc(o.cardValueUsdc)} USDC`),
            h("button", {
              class: "gc-code",
              title: revealed ? "Code" : "Click to show the code",
              onclick: () => { revealed ? state.revealed.delete(p.id) : state.revealed.add(p.id); render(); },
            }, revealed ? o.code : `${o.code.slice(0, 4)}-****-****-****  (show)`))
        : null,
      o ? h("dl", { class: "rows" },
            h("div", { class: "row" }, h("dt", {}, "Redeemed for"), h("dd", {}, `${usdc(o.productPriceUsdc)} USDC`)),
            h("div", { class: "row" }, h("dt", {}, "Left on the card"), h("dd", {}, `${usdc(o.remainingUsdc)} USDC`))) : null,
      p.executedTxHash ? h("a", { class: "link", href: SNOWTRACE + p.executedTxHash, target: "_blank", rel: "noreferrer" }, "View payment on Snowtrace") : null,
      h("button", { class: "primary", style: "width:100%;margin-top:12px", onclick: reset }, "Buy something else"));
  }

  if (p.status === "rejected" || p.status === "stale") {
    const blocked = red || (p.history.some((x) => x.actor === "guardian" && x.action === "reject"));
    return h("div", { class: `card ${blocked ? "blocked" : ""}` },
      h("h3", {}, blocked ? "Stopped. Your money is safe." : p.status === "stale" ? "This payment expired" : "Cancelled"),
      h("p", { class: "sub" }, blocked ? "The Guardian refused to sign, so nothing was paid." : "Nothing was paid."),
      details(p, o),
      blocked ? verdictBox(p) : null,
      h("button", { class: "primary", style: "width:100%", onclick: reset }, "Try something else"));
  }

  // pending
  const humanDone = signedBy(p, "human");
  return h("div", { class: "card" },
    h("h3", {}, humanDone || busy ? "Sending on Avalanche..." : "Approve this purchase?"),
    h("p", { class: "sub" }, p.proposer === "shopper" ? "Proposed by your shopping agent" : "Proposed by you"),
    details(p, o),
    verdictBox(p),
    humanDone || busy
      ? h("div", { class: "status-line" }, h("span", { class: "spinner" }), "Signing and executing on Fuji...")
      : h("div", { class: "actions" },
          h("button", { class: "ghost", onclick: () => cancel(p) }, "Reject"),
          h("button", { class: "primary", disabled: !p.guardian || red, onclick: () => approve(p) }, red ? "Blocked" : "Approve")));
}

// ---------- feed ----------
function addEvents(events) {
  if (!events.length) return;
  const first = state.since === undefined;
  state.since = events[events.length - 1].index;
  const feed = $("feed");
  const atBottom = feed.scrollTop + feed.clientHeight >= feed.scrollHeight - 20;
  feed.querySelector(".empty")?.remove();
  for (const e of first ? events.slice(-12) : events) {
    if (e.type === "tool_result") continue; // keep the feed readable: calls, thoughts, verdicts, wallet steps
    const tool = e.type === "tool_call";
    const text = String(e.text).replace(/\s+/g, " ").slice(0, 320);
    feed.append(h("li", {}, h("span", { class: `who ${e.agent}` }, e.agent), h("span", { class: `what ${tool ? "tool" : ""}` }, text)));
  }
  while (feed.children.length > 120) feed.firstChild.remove();
  if (atBottom) feed.scrollTop = feed.scrollHeight;
}

// ---------- activity ----------
function renderActivity() {
  if ($("tab-activity").hidden) return;
  $("orders").replaceChildren(
    ...(state.orders.length
      ? state.orders.slice(0, 20).map((o) =>
          h("li", {},
            h("div", { class: "l1" }, h("span", {}, o.product), h("span", { class: `pill ${o.status}` }, o.status.replace("_", " "))),
            h("div", { class: "l2" }, h("span", {}, `${o.shop} card ${usdc(o.cardValueUsdc)} USDC from ${o.store}`), h("span", {}, new Date(o.createdAt).toLocaleTimeString()))))
      : [h("li", {}, h("span", { class: "l2" }, "No gift card orders yet."))]),
  );
  $("proposals").replaceChildren(
    ...state.proposals.slice(0, 25).map((p) =>
      h("li", {},
        h("div", { class: "l1" },
          h("span", {}, p.kind === "raw" ? "Contract call" : `${usdc(p.amountUsdc)} USDC`),
          h("span", { class: `pill ${p.status}` }, p.status)),
        h("div", { class: "l2" },
          h("span", {}, (p.memo || short(p.to)).slice(0, 60)),
          p.executedTxHash
            ? h("a", { class: "link", href: SNOWTRACE + p.executedTxHash, target: "_blank", rel: "noreferrer" }, "Snowtrace")
            : h("span", {}, p.guardian ? p.guardian.verdict : "")))),
  );
}

// ---------- wiring ----------
function showTab(name) {
  for (const t of document.querySelectorAll(".tab")) {
    const on = t.dataset.tab === name;
    t.classList.toggle("active", on);
    t.setAttribute("aria-selected", String(on));
  }
  document.querySelector(".tabs").dataset.active = name;
  $("tab-buy").hidden = name !== "buy";
  $("tab-activity").hidden = name !== "activity";
  renderActivity();
}

document.querySelectorAll(".tab").forEach((t) => t.addEventListener("click", () => showTab(t.dataset.tab)));
document.querySelectorAll("#examples .chip").forEach((c) => c.addEventListener("click", () => { $("item").value = c.textContent; $("item").focus(); }));
$("ask").addEventListener("submit", findIt);
$("addr").addEventListener("click", async () => {
  if (!state.safe) return;
  await navigator.clipboard.writeText(state.safe.address);
  $("addr").textContent = "Copied";
  setTimeout(() => ($("addr").textContent = short(state.safe.address)), 1200);
});
$("feed").append(h("li", { class: "empty" }, "Agent steps appear here."));

pollSafe();
poll();
setInterval(poll, 1500);
setInterval(pollSafe, 6000);
