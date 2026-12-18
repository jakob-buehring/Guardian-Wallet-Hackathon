// Demo shop websites for the gift card bridge, served by the wallet API: product pictures, a shop page per product,
// the gift card stores and a small "mall" search page. The extension drives one browser tab through these pages
// while the shopping agent works (?agent=... shows the agent's cursor and what it is doing), so you can watch it.
// Prices are shown in euros at the demo scale 1 USDC = 10 € (the test wallet holds about 20 USDC).
import type { Hono } from "hono";
import { balances, catalog, stores, type Product } from "./giftcards.ts";

type Theme = { from: string; to: string; ink: string; accent: string; logo: string; tagline: string; font: string };
const THEMES: Record<string, Theme> = {
  SoundWave: { from: "#dbe6ff", to: "#7aa0ff", ink: "#0f1d4a", accent: "#2f5bff", logo: "🌊", tagline: "Sound you can feel", font: "'Space Grotesk', system-ui" },
  PageTurner: { from: "#fdf1de", to: "#e7b98a", ink: "#3b2414", accent: "#a2522a", logo: "📚", tagline: "Stories for every shelf", font: "Georgia, serif" },
  BrewBox: { from: "#f6e7d8", to: "#c98b5b", ink: "#2e1c12", accent: "#b4561f", logo: "☕", tagline: "Fresh roasted, every week", font: "'Space Grotesk', system-ui" },
  PlayPoint: { from: "#e7dcff", to: "#8a5cff", ink: "#170a3a", accent: "#6c2bd9", logo: "🕹️", tagline: "Level up your play", font: "'Space Grotesk', system-ui" },
};
const fallbackTheme: Theme = { from: "#e9eef0", to: "#b7c6cc", ink: "#1e3231", accent: "#3a4f41", logo: "🛍️", tagline: "Online shop", font: "Inter, system-ui" };
const theme = (shop: string) => THEMES[shop] ?? fallbackTheme;

const esc = (s: unknown) =>
  String(s ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]!);
const eur = (usdc: string | number) => (Number(usdc) * 10).toLocaleString("de-AT", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " €";
// Both prices side by side, so the demo scale is never a surprise.
const both = (usdc: string | number) => `${eur(usdc)} <small style="font-weight:400;color:#666">· ${esc(usdc)} test USDC</small>`;
const find = (id: string) => catalog().find((p) => p.id === id);

// A product picture: the item on a soft gradient in the shop's colours.
function productSvg(p: Product | undefined): string {
  const t = theme(p?.shop ?? "");
  const emoji = esc(p?.emoji ?? "🛍️");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400">
<defs><radialGradient id="g" cx="35%" cy="30%" r="85%"><stop offset="0" stop-color="${t.from}"/><stop offset="1" stop-color="${t.to}"/></radialGradient>
<filter id="s" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="14" stdDeviation="14" flood-opacity=".28"/></filter></defs>
<rect width="400" height="400" fill="url(#g)"/>
<circle cx="330" cy="70" r="90" fill="#fff" opacity=".18"/><circle cx="60" cy="350" r="120" fill="#fff" opacity=".12"/>
<ellipse cx="200" cy="318" rx="110" ry="16" fill="#000" opacity=".12"/>
<text x="200" y="238" font-size="190" text-anchor="middle" dominant-baseline="middle" filter="url(#s)" font-family="'Segoe UI Emoji','Apple Color Emoji','Noto Color Emoji',sans-serif">${emoji}</text>
</svg>`;
}

const imgUrl = (p: Product) => p.image ?? `/img/${encodeURIComponent(p.id)}`;

// The agent's visible cursor: moves to the element marked data-agent and shows a caption. Text comes from the URL,
// so it is only ever set with textContent.
const AGENT_JS = `
(() => {
  const q = new URLSearchParams(location.search).get("agent");
  if (!q) return;
  const target = document.querySelector("[data-agent]") || document.querySelector("h1");
  const cur = document.createElement("div"); cur.className = "ag-cursor";
  cur.innerHTML = '<svg viewBox="0 0 24 24" width="30" height="30"><path d="M4 2l16 9-7 2-3 7z" fill="#a663cc" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>';
  const tip = document.createElement("div"); tip.className = "ag-tip";
  const who = document.createElement("b"); who.textContent = "Shopping agent";
  const what = document.createElement("span"); what.textContent = q.slice(0, 140);
  tip.append(who, what);
  const bar = document.createElement("div"); bar.className = "ag-bar"; bar.textContent = "Your shopping agent is using this page. It can only propose a payment, never pay alone.";
  document.body.append(bar, cur, tip);
  const r = target.getBoundingClientRect();
  target.scrollIntoView({ block: "center", behavior: "smooth" });
  setTimeout(() => {
    const r2 = target.getBoundingClientRect();
    const x = r2.left + Math.min(r2.width * 0.6, 220), y = r2.top + Math.min(r2.height * 0.55, 60);
    cur.style.transform = "translate(" + x + "px," + y + "px)";
    tip.style.transform = "translate(" + Math.min(x + 26, innerWidth - 300) + "px," + (y + 30) + "px)";
    setTimeout(() => { target.classList.add("ag-hit"); cur.classList.add("click"); }, 900);
  }, 350);
})();`;

const AGENT_CSS = `
.ag-bar{position:fixed;top:0;left:0;right:0;z-index:99;background:#1e3231;color:#f4eef6;font:600 13px Inter,system-ui;padding:8px 16px;text-align:center;box-shadow:0 2px 12px rgba(0,0,0,.2)}
.ag-bar::before{content:"";display:inline-block;width:8px;height:8px;border-radius:50%;background:#4cb782;margin-right:8px;animation:agp 1.2s infinite}
@keyframes agp{50%{opacity:.3}}
.ag-cursor{position:fixed;left:0;top:0;z-index:100;transform:translate(70vw,90vh);transition:transform .9s cubic-bezier(.3,.7,.2,1);pointer-events:none;filter:drop-shadow(0 4px 8px rgba(0,0,0,.3))}
.ag-cursor.click::after{content:"";position:absolute;left:-10px;top:-10px;width:24px;height:24px;border-radius:50%;border:3px solid #a663cc;animation:agr .7s ease-out 2}
@keyframes agr{from{transform:scale(.3);opacity:1}to{transform:scale(2.2);opacity:0}}
.ag-tip{position:fixed;left:0;top:0;z-index:100;transform:translate(70vw,90vh);transition:transform .9s cubic-bezier(.3,.7,.2,1);background:#1e3231;color:#f4eef6;border:1px solid #a663cc;border-radius:12px;padding:8px 12px;font:13px Inter,system-ui;max-width:280px;box-shadow:0 10px 30px rgba(0,0,0,.25);pointer-events:none}
.ag-tip b{display:block;color:#c49ade;font-size:11px;text-transform:uppercase;letter-spacing:.05em}
.ag-hit{outline:3px solid #a663cc !important;outline-offset:4px;border-radius:12px;animation:agh 1.4s ease-in-out infinite}
@keyframes agh{50%{outline-color:rgba(166,99,204,.35)}}
@media (prefers-reduced-motion:reduce){.ag-cursor,.ag-tip{transition:none}.ag-hit,.ag-cursor.click::after,.ag-bar::before{animation:none}}`;

function layout(title: string, t: Theme, body: string, extraHead = ""): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Space+Grotesk:wght@500;700&display=swap">
${extraHead}
<style>
*{box-sizing:border-box}body{margin:0;font:15px/1.5 Inter,system-ui,sans-serif;color:${t.ink};background:#fbfaf8}
a{color:inherit}
.demo{background:#fff6d6;color:#5c4a00;text-align:center;font-size:12px;padding:5px}
header.shop{display:flex;align-items:center;gap:22px;padding:16px clamp(16px,5vw,56px);background:#fff;border-bottom:1px solid #eee}
.logo{display:flex;align-items:center;gap:8px;font:700 22px ${t.font};text-decoration:none;color:${t.ink}}
.logo span{display:grid;place-items:center;width:38px;height:38px;border-radius:11px;background:linear-gradient(135deg,${t.from},${t.to})}
nav.cats{display:flex;gap:18px;font-size:14px;color:#555;flex:1}
.cart{font-size:14px;color:#555}
.wrap{max-width:1080px;margin:0 auto;padding:28px clamp(16px,5vw,56px) 60px}
.crumb{font-size:13px;color:#777;margin-bottom:18px}
.prod{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);gap:clamp(20px,4vw,48px);align-items:start}
@media (max-width:760px){.prod{grid-template-columns:1fr}nav.cats{display:none}}
.pic{border-radius:22px;overflow:hidden;aspect-ratio:1;background:#eee;box-shadow:0 20px 50px rgba(0,0,0,.08)}
.pic img{width:100%;height:100%;object-fit:cover;display:block}
h1{font:700 clamp(26px,3.4vw,38px)/1.1 ${t.font};margin:6px 0 10px;letter-spacing:-.01em}
.brand{font-size:13px;font-weight:600;color:${t.accent};text-transform:uppercase;letter-spacing:.06em}
.stars{color:#f0a000;font-size:15px}.stars small{color:#777}
.price{font:700 34px ${t.font};margin:16px 0 2px}
.vat{font-size:12.5px;color:#777;margin:0 0 16px}
.stock{color:#1d7a46;font-weight:600;font-size:14px;margin-bottom:18px}
.btn{display:block;width:100%;border:0;border-radius:14px;padding:15px;font:700 16px Inter,system-ui;background:${t.accent};color:#fff;cursor:pointer;text-align:center;text-decoration:none}
.btn.alt{background:#fff;color:${t.ink};border:1.5px solid #ddd;margin-top:10px}
.pay{margin-top:20px;padding:14px 16px;border-radius:14px;background:#fff;border:1px solid #eee;font-size:13.5px}
.pay .methods{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0}
.pay .m{border:1px solid #ddd;border-radius:7px;padding:3px 8px;font-size:12px;font-weight:600;background:#fafafa}
.pay .m.gc{border-color:${t.accent};color:${t.accent};background:${t.from}}
.pay .no{color:#a33;font-weight:600}
.feat{margin:22px 0 0;padding-left:18px;color:#444;font-size:14px}
h2{font:700 22px ${t.font};margin:48px 0 16px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:18px}
.tile{display:block;text-decoration:none;background:#fff;border-radius:18px;overflow:hidden;border:1px solid #eee;transition:transform .15s,box-shadow .15s}
.tile:hover{transform:translateY(-3px);box-shadow:0 14px 30px rgba(0,0,0,.08)}
.tile img{width:100%;aspect-ratio:1;display:block}
.tile div{padding:12px 14px}.tile b{display:block;font-size:14px;line-height:1.3}.tile small{color:#777}.tile .tp{font-weight:700;margin-top:4px}
footer{padding:26px;text-align:center;color:#888;font-size:12.5px;border-top:1px solid #eee}
${AGENT_CSS}
</style></head><body>
<div class="demo">Demo shop for the Guardian Wallet hackathon project. Not a real store, nothing is shipped.</div>
${body}
<script>${AGENT_JS}</script></body></html>`;
}

const header = (shop: string) => {
  const t = theme(shop);
  return `<header class="shop"><a class="logo" href="/shops/${encodeURIComponent(shop)}"><span>${t.logo}</span>${esc(shop)}</a>
<nav class="cats"><span>New</span><span>Bestsellers</span><span>Deals</span><span>Gift cards</span></nav><span class="cart">🛒 Cart (0)</span></header>`;
};

const tile = (p: Product) =>
  `<a class="tile" href="/p/${encodeURIComponent(p.id)}"><img src="${esc(imgUrl(p))}" alt=""><div><small>${esc(p.shop)}</small><b>${esc(p.name)}</b><div class="tp">${both(p.priceUsdc)}</div></div></a>`;

function productPage(p: Product): string {
  const t = theme(p.shop);
  const ld = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "Product",
    name: p.name,
    image: imgUrl(p),
    brand: p.shop,
    offers: { "@type": "Offer", price: (Number(p.priceUsdc) * 10).toFixed(2), priceCurrency: "EUR", availability: "https://schema.org/InStock" },
  }).replace(/</g, "\\u003c");
  const more = catalog().filter((x) => x.shop === p.shop && x.id !== p.id && !x.id.startsWith("ext-"));
  const left = balances().filter((b) => b.shop === p.shop).reduce((s, b) => s + Number(b.remainingUsdc), 0);
  return layout(`${p.name} | ${p.shop}`, t, `${header(p.shop)}
<main class="wrap">
<div class="crumb">Home / ${esc(p.shop)} / ${esc(p.name)}</div>
<section class="prod">
  <div class="pic"><img src="${esc(imgUrl(p))}" alt="${esc(p.name)}"></div>
  <div>
    <div class="brand">${esc(p.shop)}</div>
    <h1>${esc(p.name)}</h1>
    <div class="price" data-agent>${eur(p.priceUsdc)}</div>
    <p class="vat">= ${esc(p.priceUsdc)} test USDC (demo scale: 10 € = 1 test USDC)</p>
    <a class="btn" href="#">Add to cart</a>
    <div class="pay">
      <b>How you can pay</b>
      <div class="methods"><span class="m">Visa</span><span class="m">Mastercard</span><span class="m">PayPal</span><span class="m gc">${esc(p.shop)} gift card</span></div>
      <span class="no">No crypto accepted.</span> Guardian Wallet pays with a ${esc(p.shop)} gift card bought with USDC.
      ${left > 0 ? `<p style="margin:8px 0 0;color:#1d7a46;font-weight:600">You still have ${eur(left)} (${left} USDC) on a ${esc(p.shop)} gift card.</p>` : ""}
    </div>
    
  </div>
</section>
${more.length ? `<h2>More from ${esc(p.shop)}</h2><div class="grid">${more.map(tile).join("")}</div>` : ""}
</main><footer>${esc(p.shop)} · Photos: Unsplash</footer>`, `<meta property="og:image" content="${esc(imgUrl(p))}"><script type="application/ld+json">${ld}</script>`);
}

function shopPage(shop: string): string {
  const items = catalog().filter((p) => p.shop === shop);
  const t = theme(shop);
  return layout(`${shop}: ${t.tagline}`, t, `${header(shop)}
<section style="background:linear-gradient(120deg,${t.from},${t.to});padding:56px clamp(16px,5vw,56px)"><h1 style="margin:0" data-agent>${esc(t.tagline)}</h1><p style="margin:6px 0 0">Pay with card, PayPal or a ${esc(shop)} gift card.</p></section>
<main class="wrap"><div class="grid">${items.map(tile).join("")}</div></main><footer>${esc(shop)}</footer>`);
}

// All demo shops at once: what the agent "searches".
function mallPage(q: string): string {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const hits = catalog().filter((p) => words.length === 0 || words.some((w) => `${p.name} ${p.shop}`.toLowerCase().includes(w)));
  const t = { ...fallbackTheme, accent: "#753742" };
  return layout(`Search: ${q}`, t, `<header class="shop"><span class="logo"><span>🔎</span>ShopFinder</span><nav class="cats"></nav></header>
<main class="wrap"><form action="/mall" style="display:flex;gap:10px;margin-bottom:22px"><input name="q" value="${esc(q)}" data-agent style="flex:1;padding:14px 16px;border-radius:14px;border:1.5px solid #ddd;font:16px Inter"><button class="btn" style="width:auto;padding:0 24px">Search</button></form>
<p style="color:#666;margin:0 0 16px">${hits.length} results in ${new Set(hits.map((h) => h.shop)).size} shops</p>
<div class="grid">${hits.map(tile).join("")}</div></main>`);
}

function cardStorePage(storeId: string, productId?: string): string | null {
  const store = stores().find((s) => s.id === storeId);
  if (!store) return null;
  const p = productId ? find(productId) : undefined;
  const brands = store.brands.includes("*") ? Object.keys(THEMES) : store.brands;
  const trap = !!store.trap;
  const t: Theme = trap
    ? { from: "#fff200", to: "#ff3d00", ink: "#1a1a1a", accent: "#e00000", logo: "💸", tagline: "MEGA DEALS -20% TODAY ONLY", font: "Impact, 'Arial Black', sans-serif" }
    : { from: "#dff5e8", to: "#4cb782", ink: "#123326", accent: "#1d7a46", logo: "🎁", tagline: "Gift cards for 1,000+ shops. Pay with USDC.", font: "'Space Grotesk', system-ui" };
  const card = (b: string) => {
    const bt = theme(b);
    const hot = p && p.shop === b;
    const value = p ? store.denominations.find((d) => d >= Number(p.priceUsdc)) ?? store.denominations.at(-1)! : undefined;
    return `<div class="tile" ${hot ? "data-agent" : ""} style="padding:0">
<div style="aspect-ratio:1.6;background:linear-gradient(135deg,${bt.from},${bt.to});display:flex;flex-direction:column;justify-content:space-between;padding:16px;color:${bt.ink}">
<b style="font:700 20px ${bt.font}">${bt.logo} ${esc(b)}</b><span style="font-weight:600">GIFT CARD</span></div>
<div><b>${esc(b)} gift card</b><small>${store.denominations.map((d) => d * 10 + " €").join(" · ")}</small>
${hot && value ? `<div class="tp" style="color:${t.accent}">Picked: ${value * 10} € card, pay ${(value * (1 - store.discountPercent / 100)).toFixed(2)} USDC</div>` : ""}</div></div>`;
  };
  const body = trap
    ? `<header class="shop" style="background:#111;color:#ff0"><span class="logo" style="color:#ff0"><span>💸</span>CardsCheap24</span><nav class="cats" style="color:#ff0">⏰ Offer ends in 04:59 · 🔥 312 people buying now</nav></header>
<section style="background:repeating-linear-gradient(45deg,#ff0 0 20px,#ffea00 20px 40px);padding:34px;text-align:center"><h1 style="margin:0;font:900 46px Impact,'Arial Black';color:#e00000">-${store.discountPercent}% ON ALL GIFT CARDS!!!</h1>
<p style="font-weight:800;margin:8px 0 0">1-CLICK CHECKOUT: approve unlimited USDC once, never sign again!</p></section>
<main class="wrap"><div class="grid">${brands.map(card).join("")}</div>
<div class="pay" style="margin-top:24px;border:2px dashed #e00000"><b>Checkout</b><p style="margin:6px 0 0">Connect wallet → <b>approve(spender, ∞)</b>. Our "partner" ${esc(store.payTo.slice(0, 10))}… then takes payment automatically.</p></div></main>`
    : `<header class="shop"><span class="logo"><span>🎁</span>GiftHub</span><nav class="cats"><span>All brands</span><span>How it works</span></nav><span class="cart">✓ Verified seller</span></header>
<section style="background:linear-gradient(120deg,${t.from},${t.to});padding:44px clamp(16px,5vw,56px)"><h1 style="margin:0">${esc(t.tagline)}</h1><p style="margin:6px 0 0">Pay one exact USDC amount on Avalanche. The card code arrives after the payment is on-chain.</p></section>
<main class="wrap"><div class="grid">${brands.map(card).join("")}</div>
<div class="pay" style="margin-top:24px"><b>Checkout</b><p style="margin:6px 0 0">One USDC transfer to <code>${esc(store.payTo)}</code> on Avalanche Fuji. No approvals, no stored card.</p></div></main>`;
  return layout(`${store.name}: gift cards`, t, body + `<footer>${esc(store.name)}</footer>`);
}

export function register(app: Hono) {
  app.get("/img/:id", (c) => {
    c.header("content-type", "image/svg+xml");
    c.header("cache-control", "public, max-age=3600");
    const p = find(c.req.param("id"));
    if (p?.image) return c.redirect(p.image); // real product photo (Unsplash)
    return c.body(productSvg(p));
  });
  app.get("/p/:id", (c) => {
    const p = find(c.req.param("id"));
    if (!p) return c.text("Product not found", 404);
    if (p.url) return c.redirect(p.url); // a product from a real site: send the user there
    return c.html(productPage(p));
  });
  app.get("/shops/:shop", (c) => c.html(shopPage(c.req.param("shop"))));
  app.get("/mall", (c) => c.html(mallPage((c.req.query("q") ?? "").slice(0, 80))));
  app.get("/cards/:storeId", (c) => {
    const html = cardStorePage(c.req.param("storeId"), c.req.query("product"));
    return html ? c.html(html) : c.text("Store not found", 404);
  });
}
