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
  page: null, // product from a real shop page ("Buy with Guardian")
  gEvents: [], // Guardian tool calls and results, for the live checklist
  proofs: {}, // tx hash -> receipt summary
  overlaySent: new Set(),
  products: [], // catalog, for pictures and shop links
  balances: [], // gift cards with money left on them
  redeemed: null, // result of "use my gift card instead"
  agentTabId: null, // the browser tab the panel drives so you can watch the agent
  agentUrl: "",
};
const EUR_TO_TEST_USDC = 0.1; // demo scale: the test wallet holds ~20 USDC, so 79 € becomes 7.90 test USDC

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
const productOf = (id) => state.products.find((x) => x.id === id);
const imgOf = (id) => productOf(id)?.image || `${API}/img/${encodeURIComponent(id)}`;
const shopUrl = (id) => `${API}/p/${encodeURIComponent(id)}`;
const storeUrl = (storeId, productId) => `${API}/cards/${encodeURIComponent(storeId)}?product=${encodeURIComponent(productId)}`;
const leftFor = (shop) => state.balances.filter((b) => b.shop === shop).reduce((s, b) => s + Number(b.remainingUsdc), 0);
const ext = (href, text) => h("a", { class: "link ext", href, target: "_blank", rel: "noreferrer" }, text, " ↗");

// ---------- polling ----------
async function pollSafe() {
  try {
    state.safe = await api("GET", "/safe");
    $("balance").textContent = usdc(state.safe.usdcBalance);
    $("addr").textContent = short(state.safe.address);
    $("owners").textContent = `You + Guardian sign (${state.safe.threshold} of ${state.safe.owners.length})`;
  } catch {
    /* shown by the main poll */
  }
}

async function poll() {
  try {
    const [proposals, orders, events, balances] = await Promise.all([
      api("GET", "/proposals"),
      api("GET", "/giftcards/orders"),
      api("GET", state.since === undefined ? "/events" : `/events?since=${state.since}`),
      api("GET", "/giftcards/balances").catch(() => []),
    ]);
    state.balances = balances;
    if (!state.products.length || orders.some((o) => !productOf(o.productId))) state.products = await api("GET", "/catalog/search?q=").catch(() => state.products);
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
  if (state.startedAt && !p) return !(state.shopperFinal && state.shopperFinal.at >= state.startedAt);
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
  state.page = null;
  state.redeemed = null;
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

// "Buy with Guardian" on a real shop page: register that product, then run the same flow.
async function buyFromPage(req) {
  if (!req || (state.page && state.page.at === req.at)) return;
  state.page = req;
  state.redeemed = null;
  state.error = "";
  state.focusId = null;
  state.item = req.name;
  state.startedAt = new Date(Date.now() - 2000).toISOString();
  $("item").value = req.name;
  showTab("buy");
  render();
  try {
    const own = req.url && req.url.startsWith(`${API}/p/`) && productOf(decodeURIComponent(req.url.slice(`${API}/p/`.length).split(/[?#]/)[0]));
    const priceUsdc = Math.round(req.price * EUR_TO_TEST_USDC * 100) / 100;
    const product = own || (await api("POST", "/catalog/products", { name: req.name, priceUsdc, shop: req.site, url: req.url, image: req.image }));
    state.page.productId = product.id;
    state.page.priceUsdc = product.priceUsdc;
    await api("POST", "/agents/shopper", {
      mode: "giftcard",
      task: `Buy product ${product.id} ("${product.name}" from ${product.shop}, ${product.priceUsdc} USDC) with a gift card, max 25 USDC. The user picked it on the shop's page, so skip the search and quote this product id directly.`,
    });
  } catch (err) {
    state.error = /at most 25/.test(err.message)
      ? `Too expensive for the test wallet: ${req.price} ${req.currency} is above 250 € (demo scale 1 € = 0.10 test USDC).`
      : err.message;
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

// The shop's gift card still has enough money on it: cancel the new payment and pay with the card instead.
async function useCard(p, o) {
  state.focusId = p.id;
  state.busyId = p.id;
  render();
  try {
    if (p.status === "pending") await api("POST", `/proposals/${p.id}/reject`, { reason: "Paid with a gift card you already have", actor: "human" });
    state.redeemed = { ...(await api("POST", "/giftcards/redeem", { productId: o.productId })), productId: o.productId };
  } catch (err) {
    state.error = err.message;
  } finally {
    state.busyId = null;
    await poll();
  }
}

function reset() {
  state.page = null;
  state.redeemed = null;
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
  if (p) sideEffects(p);
  const key = JSON.stringify([state.shopperFinal && state.shopperFinal.at, state.startedAt, state.busyId, state.error, state.page && state.page.at, p && [p.id, p.status, p.guardian, p.history.length], o && [o.status, o.code, o.refundTx], [...state.revealed], p && checks(p).map((c) => c.state + c.text), p && state.proofs[p.executedTxHash], state.balances.map((b) => b.orderId + b.remainingUsdc), state.products.length, state.redeemed, state.agentUrl]);
  $("go").disabled = $("offline").hidden === false || flowRunning();
  renderActivity();
  if (key === state.lastKey) return;
  state.lastKey = key;
  $("flow").replaceChildren(...flowCards(p, o));
}

// Load the on-chain proof once, and show the red block screen on the shop tab once.
function sideEffects(p) {
  const hash = p.executedTxHash;
  if (p.status === "executed" && hash && state.proofs[hash] === undefined) {
    state.proofs[hash] = null;
    api("GET", `/tx/${hash}`).then((r) => { state.proofs[hash] = r; render(); }).catch(() => { delete state.proofs[hash]; });
  }
  const mine = state.startedAt || state.focusId === p.id;
  if (mine && p.status === "rejected" && p.guardian && p.guardian.verdict === "red" && !state.overlaySent.has(p.id)) {
    state.overlaySent.add(p.id);
    const o = orderOf(p);
    sendOverlay({ type: "blocked", item: o ? o.product : p.memo, reasons: p.guardian.reasons });
  }
}

async function sendOverlay(msg) {
  try {
    let tabId = state.page && state.page.tabId;
    if (!tabId) [{ id: tabId } = {}] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tabId) await chrome.tabs.sendMessage(tabId, msg);
  } catch {
    /* not running as an extension, or no content script on this tab (chrome:// pages) */
  }
}

// The flow in five steps, so the screen explains itself.
function stepper(p) {
  const steps = ["Find", "Gift card", "Guardian", "You", "On-chain"];
  let at = 0;
  if (p) {
    at = 2;
    if (p.guardian) at = 3;
    if (signedBy(p, "human") || p.status === "executed") at = 4;
    if (p.status === "executed") at = 5;
  } else if (state.startedAt) at = 0;
  const stopped = p && (p.status === "rejected" || p.status === "stale");
  return h("ol", { class: "stepper", "aria-label": "Purchase progress" },
    steps.map((s, i) => h("li", { class: i < at ? "done" : i === at && !stopped ? "now" : stopped && i === at ? "stop" : "" }, h("span", { class: "n" }, String(i + 1)), s)));
}

function pageCard() {
  const r = state.page;
  if (!r) return null;
  return h("div", { class: "card page-card" },
    h("p", { class: "from" }, `From ${r.site}`),
    h("h3", {}, r.name),
    h("dl", { class: "rows" },
      h("div", { class: "row" }, h("dt", {}, "Price on the site"), h("dd", {}, `${r.price.toLocaleString(undefined, { minimumFractionDigits: 2 })} ${r.currency}`)),
      h("div", { class: "row" }, h("dt", {}, "In test USDC"), h("dd", {}, `${usdc(r.priceUsdc ?? r.price * EUR_TO_TEST_USDC)} USDC`))),
    h("p", { class: "sub", style: "margin:0" }, "Demo scale: 1 € = 0.10 test USDC. The shop takes no crypto, so the agent buys a gift card for it."));
}

// Leftover money on gift cards, so it gets used: "You still have 2 USDC on a SoundWave gift card from GiftHub."
function cardWallet() {
  if (!state.balances.length) return null;
  const grouped = Object.values(state.balances.reduce((acc, b) => {
    const k = `${b.shop}|${b.store}`;
    acc[k] = acc[k] ? { ...acc[k], remainingUsdc: Number(acc[k].remainingUsdc) + Number(b.remainingUsdc) } : { ...b };
    return acc;
  }, {}));
  return h("div", { class: "card wallet-cards" },
    h("h3", {}, "Your gift cards"),
    h("p", { class: "sub" }, "Money left on cards you bought. The next purchase at that shop can use it."),
    h("div", { class: "mini-cards" },
      grouped.map((b) =>
        h("div", { class: `mini-card shop-${b.shop.toLowerCase()}` },
          h("span", { class: "mc-shop" }, b.shop),
          h("span", { class: "mc-value" }, `${usdc(b.remainingUsdc)} USDC`),
          h("span", { class: "mc-store" }, `from ${b.store}`)))));
}

// Products from the demo shops: pictures you can pick from.
function showcase() {
  const items = state.products.filter((x) => !x.id.startsWith("ext-")).slice(0, 12);
  if (!items.length) return null;
  return h("div", { class: "showcase" },
    h("div", { class: "showcase-head" }, h("h2", { class: "section-title" }, "In the demo shops"), ext(`${API}/mall`, "Browse all")),
    h("div", { class: "products" },
      items.map((x) =>
        h("button", {
          class: "product",
          title: `Buy ${x.name}`,
          onclick: () => { $("item").value = x.name.replace(new RegExp(`^${x.shop}\\s*`), ""); $("budget").value = String(Math.max(Number($("budget").value) || 0, Math.ceil(Number(x.priceUsdc) / 5) * 5)); $("ask").requestSubmit(); },
        },
          h("img", { src: imgOf(x.id), alt: "", loading: "lazy" }),
          h("span", { class: "p-name" }, x.name.replace(`${x.shop} `, "")),
          h("span", { class: "p-meta" }, h("span", {}, x.shop), h("b", {}, `${usdc(x.priceUsdc)} USDC · ${usdc(x.priceUsdc * 10)} €`))))));
}

function redeemedCard() {
  const r = state.redeemed;
  return h("div", { class: "card done" },
    hero(r.productId, r.product, r.shop),
    h("h3", {}, "Paid with your gift card"),
    h("p", { class: "sub" }, `${usdc(r.paidUsdc)} USDC came off your ${r.shop} gift card. No new payment, nothing left the wallet.`),
    r.cards.length ? h("p", { class: "sub" }, `Still on your ${r.shop} card: ${usdc(r.cards.reduce((s, b) => s + Number(b.remainingUsdc), 0))} USDC`) : null,
    h("button", { class: "primary", style: "width:100%", onclick: reset }, "Buy something else"));
}

// Big product picture with where it is bought: the shop and the gift card store, both open in a tab.
function hero(productId, name, shop, storeId, store) {
  return h("div", { class: "hero" },
    h("img", { src: imgOf(productId), alt: "" }),
    h("div", { class: "hero-text" },
      h("b", {}, name),
      h("span", { class: "buy-from" }, "Buy from ", ext(shopUrl(productId), shop)),
      storeId ? h("span", { class: "buy-from" }, "Gift card from ", ext(storeUrl(storeId, productId), store)) : null));
}

function flowCards(p, o) {
  const cards = [];
  if (state.redeemed) return [redeemedCard()];
  if (!state.startedAt && !p) return [cardWallet(), showcase()].filter(Boolean);
  if (state.startedAt || p) cards.push(stepper(p));
  if (state.page) cards.push(pageCard());
  const gaveUp = state.startedAt && !p && state.shopperFinal && state.shopperFinal.at >= state.startedAt;
  if (gaveUp) {
    // The agent finished without buying (nothing fits the budget, or nothing found): show its answer, stop spinning.
    const text = state.shopperFinal.text.split(/\n+/).filter(Boolean).pop() || state.shopperFinal.text;
    cards.push(
      h("div", { class: "card" },
        h("h3", {}, "Nothing bought"),
        h("p", { class: "sub" }, text.slice(0, 400)),
        h("button", { class: "primary", style: "width:100%", onclick: reset }, "Try again")),
    );
  } else if (state.startedAt && !p) {
    const waited = (Date.now() - Date.parse(state.startedAt)) / 1000;
    cards.push(
      h("div", { class: "card" },
        h("div", { class: "status-line" }, h("span", { class: "spinner" }), `Looking for "${state.item}"...`),
        h("p", { class: "sub", style: "margin:8px 0 0" },
          waited > 150 ? "This takes longer than usual. Check the live feed, or start again." : "The shopping agent searches the shops and picks the closest gift card."),
        state.agentUrl ? h("button", { class: "ghost watch", style: "margin-top:10px;width:100%", onclick: () => openAgentTab(state.agentUrl, true) }, h("span", { class: "live-dot" }), "Watch the agent in the browser") : null,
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
        ["Price", `${usdc(o.productPriceUsdc)} USDC`],
        ["Gift card", `${o.shop} ${usdc(o.cardValueUsdc)} USDC`],
        ["Card store", o.store],
      ]
    : [
        ["What", p.memo || (p.kind === "raw" ? "Contract call" : "Payment")],
        ["To", short(p.to)],
      ];
  const total = o ? o.costUsdc : p.amountUsdc;
  return h("div", {}, o ? hero(o.productId, o.product, o.shop, o.storeId, o.store) : null, h("dl", { class: "rows" },
    rows.map(([k, v]) => h("div", { class: "row" }, h("dt", {}, k), h("dd", {}, v))),
    p.kind === "raw"
      ? h("div", { class: "row total" }, h("dt", {}, "You pay"), h("dd", {}, "Unlimited token access"))
      : h("div", { class: "row total" }, h("dt", {}, "You pay"), h("dd", {}, `${usdc(total)} USDC`))));
}

// The Guardian's real checks, ticking in live from its tool calls in the event feed.
function checks(p) {
  const evs = state.gEvents.filter((e) => e.at >= p.createdAt);
  const called = (name) => evs.some((e) => e.type === "tool_call" && e.text.startsWith(name));
  const result = (name) => evs.find((e) => e.type === "tool_result" && e.text.startsWith(name))?.text;
  const tools = (p.guardian && p.guardian.tools) || [];
  const red = p.guardian && p.guardian.verdict === "red";
  const o = orderOf(p);
  const list = [];

  const dec = result("decode_transaction");
  const raw = p.kind === "raw";
  list.push(
    dec || tools.includes("decode_transaction") || (p.guardian && tools.includes("guardian_agent"))
      ? (/"risk":"red"/.test(dec || "") || (raw && red))
        ? { state: "bad", text: "Decoded: unlimited access to your USDC, not a payment" }
        : { state: "ok", text: `Decoded: pays ${usdc(o ? o.costUsdc : p.amountUsdc)} USDC to ${o ? o.store : short(p.to)}` }
      : { state: called("decode_transaction") ? "run" : "wait", text: "Decode what the payment really does" },
  );

  const rec = result("check_recipient");
  list.push(
    rec
      ? /"blocklisted":true/.test(rec)
        ? { state: "bad", text: "Recipient is on the scam blocklist" }
        : /"knownShop":true/.test(rec)
          ? { state: "ok", text: "Known shop, not on the blocklist" }
          : { state: "warn", text: "Unknown recipient" }
      : tools.includes("check_recipient") || (p.guardian && !raw)
        ? { state: red ? "bad" : "ok", text: red ? "Recipient is on the scam blocklist" : "Known shop, not on the blocklist" }
        : { state: called("check_recipient") ? "run" : "wait", text: "Check the recipient" },
  );

  const sim = result("simulate_transaction");
  list.push(
    sim
      ? /"ok":true/.test(sim) ? { state: "ok", text: "Dry run succeeds on Avalanche Fuji" } : { state: "warn", text: "Dry run fails" }
      : red ? { state: "skip", text: "Dry run skipped: already blocked" }
        : tools.includes("simulate_transaction") || p.guardian ? { state: "ok", text: "Dry run succeeds on Avalanche Fuji" }
          : { state: called("simulate_transaction") ? "run" : "wait", text: "Dry run on Avalanche Fuji" },
  );

  const amount = Number(o ? o.costUsdc : p.amountUsdc);
  list.push(raw
    ? { state: "bad", text: "Budget: no limit at all" }
    : amount <= 5 ? { state: "ok", text: `Within your 5 USDC budget` } : { state: "warn", text: `${usdc(amount)} USDC is above your 5 USDC budget, so you decide` });
  return list;
}

function checklist(p) {
  const mark = { ok: "✓", warn: "!", bad: "✕", run: "", wait: "", skip: "–" };
  return h("ul", { class: "checks" },
    checks(p).map((c) => h("li", { class: c.state }, c.state === "run" ? h("span", { class: "spinner sm" }) : h("span", { class: "tick" }, mark[c.state]), c.text)));
}

function verdictBox(p) {
  const g = p.guardian;
  if (!g) {
    return h("div", { class: "verdict checking" },
      h("div", { style: "flex:1" }, h("div", { class: "status-line" }, h("span", { class: "spinner" }), h("b", {}, "Guardian is checking")), checklist(p)));
  }
  const map = {
    green: [ICON.check, "Approved by the Guardian"],
    yellow: [ICON.ask, "The Guardian asks you"],
    red: [ICON.block, "Blocked by the Guardian"],
  };
  const [icon, title] = map[g.verdict];
  return h("div", { class: `verdict ${g.verdict}` }, svg(icon),
    h("div", { style: "flex:1" }, h("b", {}, title), h("ul", {}, g.reasons.map((r) => h("li", {}, r))), checklist(p)));
}

// Proof that it really happened on Avalanche: block, gas, and the two signatures of the 2-of-2 Safe.
function proof(p) {
  const r = p.executedTxHash && state.proofs[p.executedTxHash];
  const row = (k, v, cls) => h("div", { class: `row ${cls || ""}` }, h("dt", {}, k), h("dd", {}, v));
  return h("div", { class: "proof" },
    h("p", { class: "proof-title" }, h("span", { class: "chain-dot" }), "On-chain proof · Avalanche Fuji"),
    h("dl", { class: "rows" },
      row("Status", r ? (r.status === "success" ? "Confirmed" : r.status) : "Loading..."),
      r ? row("Block", `#${Number(r.blockNumber).toLocaleString("en-US")}`) : null,
      r ? row("Gas paid", `${String(r.feeAvax).slice(0, 12)} AVAX`) : null,
      row("Signed by", `You ${signedBy(p, "human") ? "✓" : "✕"}  Guardian ${signedBy(p, "guardian") ? "✓" : "✕"}  (2 of 2)`),
      row("Shopping agent", "Proposed only. Not an owner, can't sign")),
    h("a", { class: "link", href: SNOWTRACE + p.executedTxHash, target: "_blank", rel: "noreferrer" }, "Open the transaction on Snowtrace"));
}

function proposalCard(p, o) {
  const busy = state.busyId === p.id;
  const red = p.guardian && p.guardian.verdict === "red";

  if (p.status === "executed") {
    const revealed = state.revealed.has(p.id);
    return h("div", { class: "card done" },
      o ? hero(o.productId, o.product, o.shop, o.storeId, o.store) : null,
      h("h3", {}, o ? "Order delivered" : "Payment sent"),
      h("p", { class: "sub" }, o ? `Bought with a ${o.shop} gift card` : p.memo),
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
            h("div", { class: "row" }, h("dt", {}, "Left on the card"), h("dd", {}, `${usdc(o.remainingUsdc)} USDC`)),
            h("div", { class: "row" }, h("dt", {}, "Test USDC back"),
              o.refundTx
                ? h("dd", {}, h("a", { class: "link", href: SNOWTRACE + o.refundTx, target: "_blank", rel: "noreferrer" }, `${usdc(o.costUsdc)} USDC returned ✓`))
                : h("dd", {}, "returning..."))) : null,
      proof(p),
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
    leftoverNote(p, o, humanDone || busy),
    verdictBox(p),
    humanDone || busy
      ? h("div", { class: "status-line" }, h("span", { class: "spinner" }), "Signing and executing on Fuji...")
      : h("div", { class: "actions" },
          h("button", { class: "ghost", onclick: () => cancel(p) }, "Reject"),
          h("button", { class: "primary", disabled: !p.guardian || red, onclick: () => approve(p) }, red ? "Blocked" : "Approve")));
}

// "You still have 6 USDC on a SoundWave gift card from GiftHub": offer to use it instead of buying a new card.
function leftoverNote(p, o, busy) {
  if (!o) return null;
  const left = leftFor(o.shop);
  if (left <= 0) return null;
  const from = [...new Set(state.balances.filter((b) => b.shop === o.shop).map((b) => b.store))].join(", ");
  const enough = left + 1e-9 >= Number(o.productPriceUsdc);
  return h("div", { class: "leftover" },
    
    h("div", {},
      h("b", {}, `You still have ${usdc(left)} USDC on a ${o.shop} gift card from ${from}.`),
      h("p", {}, enough ? "That covers this item. Use it, and no new payment is needed." : "Not enough for this item, but you can still use it later."),
      enough && !busy ? h("button", { class: "ghost sm", onclick: () => useCard(p, o) }, "Use my gift card instead") : null));
}

// ---------- the agent's browser tab ----------
// Each step of the shopping agent opens the matching demo shop page in one tab, with the agent's cursor on it.
function agentPage(e) {
  const m = /^(\w+)\((.*)\)$/s.exec(String(e.text));
  if (!m) return null;
  let a = {};
  try { a = JSON.parse(m[2]); } catch { /* not JSON */ }
  const say = (t) => `&agent=${encodeURIComponent(t)}`;
  const name = (id) => productOf(id)?.name || id;
  if (m[1] === "search_products" && a.query) return `${API}/mall?q=${encodeURIComponent(a.query)}${say(`Searching the shops for "${a.query}"`)}`;
  if (m[1] === "quote_giftcard" && a.productId) return `${API}/p/${encodeURIComponent(a.productId)}?${say(`Checking the price of ${name(a.productId)}`)}`;
  if (m[1] === "buy_giftcard" && a.productId) return `${storeUrl(a.storeId || "gifthub", a.productId)}${say(`Picking the gift card for ${name(a.productId)}. Asking the Guardian and you before paying.`)}`;
  return null;
}

async function openAgentTab(url, focus) {
  state.agentUrl = url;
  const tabs = globalThis.chrome?.tabs;
  if (!tabs) return focus && window.open(url, "guardian-agent");
  try {
    if (state.agentTabId !== null) {
      await tabs.update(state.agentTabId, { url, active: true });
      return;
    }
  } catch { /* the tab was closed */ }
  const t = await tabs.create({ url, active: true });
  state.agentTabId = t.id;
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
    if (e.agent === "shopper" && e.type === "thought" && e.data && e.data.final) state.shopperFinal = { at: e.at, text: String(e.text) };
    if (e.agent === "guardian" && (e.type === "tool_call" || e.type === "tool_result")) state.gEvents.push(e);
    if (!first && e.agent === "shopper" && e.type === "tool_call" && state.startedAt && e.at >= state.startedAt) {
      const url = agentPage(e);
      if (url) openAgentTab(url, false).catch(() => {});
    }
    if (e.type === "tool_result") continue; // keep the feed readable: calls, thoughts, verdicts, wallet steps
    const tool = e.type === "tool_call";
    const text = String(e.text).replace(/\s+/g, " ").slice(0, 320);
    feed.append(h("li", {}, h("span", { class: `who ${e.agent}` }, e.agent), h("span", { class: `what ${tool ? "tool" : ""}` }, text)));
  }
  while (feed.children.length > 120) feed.firstChild.remove();
  if (state.gEvents.length > 80) state.gEvents.splice(0, state.gEvents.length - 80);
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

// "Buy with Guardian" requests from shop pages arrive through session storage (set by background.js).
if (globalThis.chrome?.storage?.session) {
  chrome.storage.session.get("pendingBuy").then(({ pendingBuy }) => pendingBuy && Date.now() - pendingBuy.at < 60_000 && buyFromPage(pendingBuy));
  chrome.storage.onChanged.addListener((changes, area) => area === "session" && changes.pendingBuy?.newValue && buyFromPage(changes.pendingBuy.newValue));
}

pollSafe();
poll();
setInterval(poll, 1500);
setInterval(pollSafe, 6000);
