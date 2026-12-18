// Runs on shop pages: finds the product on the page, shows "Buy with Guardian", and shows the red block screen
// when the Guardian stops a payment. Everything is drawn in a closed Shadow DOM so the page cannot touch it.
(() => {
  if (window.top !== window || window.__guardianWallet) return;
  window.__guardianWallet = true;

  const parsePrice = (v) => {
    if (v === undefined || v === null) return NaN;
    let s = String(v).replace(/[^\d.,]/g, "");
    if (s.includes(",") && s.lastIndexOf(",") > s.lastIndexOf(".")) s = s.replace(/\./g, "").replace(",", "."); // 1.299,00
    else s = s.replace(/,/g, "");
    return Number(s);
  };

  function fromJsonLd() {
    for (const el of document.querySelectorAll('script[type="application/ld+json"]')) {
      let data;
      try { data = JSON.parse(el.textContent); } catch { continue; }
      const stack = [data];
      while (stack.length) {
        const x = stack.pop();
        if (!x || typeof x !== "object") continue;
        if (Array.isArray(x)) { stack.push(...x); continue; }
        if (x["@graph"]) stack.push(x["@graph"]);
        const type = [].concat(x["@type"] || []).join(" ");
        if (/Product/i.test(type) && x.name) {
          const offers = [].concat(x.offers || []);
          for (const o of offers) {
            const price = parsePrice(o.price ?? o.lowPrice ?? o.priceSpecification?.price);
            if (price > 0) return { name: String(x.name), price, currency: o.priceCurrency || o.priceSpecification?.priceCurrency || "EUR" };
          }
        }
      }
    }
    return null;
  }

  function fromMeta() {
    const meta = (sel) => document.querySelector(sel)?.getAttribute("content");
    const name = meta('meta[property="og:title"]') || document.querySelector("h1")?.textContent;
    const price = parsePrice(
      meta('meta[property="product:price:amount"]') || meta('meta[property="og:price:amount"]') ||
      document.querySelector('[itemprop="price"]')?.getAttribute("content") || document.querySelector('[itemprop="price"]')?.textContent,
    );
    const currency = meta('meta[property="product:price:currency"]') || meta('meta[property="og:price:currency"]') ||
      document.querySelector('[itemprop="priceCurrency"]')?.getAttribute("content") || "EUR";
    return name && price > 0 ? { name: name.trim(), price, currency } : null;
  }

  function findProduct() {
    const p = fromJsonLd() || fromMeta();
    if (!p) return null;
    const img = document.querySelector('meta[property="og:image"]')?.getAttribute("content") || document.querySelector('[itemprop="image"]')?.getAttribute("src") || "";
    let image;
    try { image = img ? new URL(img, location.href).href : undefined; } catch { image = undefined; }
    return { name: p.name.replace(/\s+/g, " ").trim().slice(0, 120), price: Math.round(p.price * 100) / 100, currency: String(p.currency).slice(0, 3).toUpperCase(), site: location.hostname, url: location.href, image };
  }

  // ---------- UI (closed shadow root) ----------
  const host = document.createElement("guardian-wallet");
  host.style.cssText = "all:initial;position:fixed;z-index:2147483647;inset:auto 0 0 auto;";
  const root = host.attachShadow({ mode: "closed" });
  root.innerHTML = `<style>
    :host{all:initial}
    *{box-sizing:border-box;font-family:Inter,system-ui,sans-serif}
    .buy{position:fixed;right:20px;bottom:20px;display:flex;align-items:center;gap:10px;padding:10px 16px 10px 10px;border:1px solid #4e6656;border-radius:999px;background:#1e3231;color:#f4eef6;box-shadow:0 10px 30px rgba(0,0,0,.35);cursor:pointer;font-size:14px;font-weight:600;transition:transform .15s}
    .buy:hover{transform:translateY(-2px)}
    .buy:focus-visible{outline:2px solid #c49ade;outline-offset:3px}
    .buy svg{width:30px;height:30px}
    .buy small{display:block;font-weight:400;color:#a9b8ae;font-size:12px}
    .x{position:fixed;right:14px;bottom:62px;width:22px;height:22px;border-radius:50%;border:1px solid #4e6656;background:#1e3231;color:#a9b8ae;cursor:pointer;font-size:12px;line-height:1}
    .shade{position:fixed;inset:0;display:grid;place-items:center;background:rgba(40,10,16,.78);backdrop-filter:blur(6px);animation:in .25s ease both}
    @keyframes in{from{opacity:0}}
    @media (prefers-reduced-motion:reduce){.shade,.panel{animation:none}}
    .panel{width:min(520px,calc(100vw - 32px));border-radius:22px;padding:28px;background:linear-gradient(160deg,#753742,#3a1d24);border:1px solid #a04c5b;color:#f4eef6;box-shadow:0 30px 80px rgba(0,0,0,.5);animation:pop .3s ease both}
    @keyframes pop{from{transform:scale(.96);opacity:0}}
    .panel svg{width:52px;height:52px;color:#ffd7de}
    .panel h1{margin:12px 0 4px;font:700 26px/1.15 "Space Grotesk",system-ui,sans-serif}
    .panel .item{margin:0 0 14px;color:#f1c7cf;font-size:14px}
    .panel ul{margin:0 0 16px;padding-left:18px;font-size:15px;line-height:1.5}
    .panel .safe{margin:0 0 20px;font-weight:600;color:#dcefe2}
    .panel button{width:100%;min-height:46px;border:0;border-radius:12px;background:#f4eef6;color:#3a1d24;font:600 15px "Space Grotesk",system-ui,sans-serif;cursor:pointer}
  </style>`;
  const mark = `<svg viewBox="0 0 100 100" aria-hidden="true"><polygon points="50,6 88.1,28 88.1,72 50,94 11.9,72 11.9,28" fill="none" stroke="#4CB782" stroke-width="8"/><path d="M76.85,34.5 L50,19 L23.15,34.5 L23.15,65.5 L50,81 L76.85,65.5 L76.85,50 L50,50" fill="none" stroke="#FFFFFF" stroke-width="8"/></svg>`;
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };

  let product = null;
  let buyBtn = null;
  let closeBtn = null;

  function showBuy() {
    product = findProduct();
    if (!product || buyBtn) return;
    buyBtn = el("button", "buy");
    buyBtn.innerHTML = mark;
    const label = el("span", "", "Buy with Guardian");
    label.append(el("small", "", `${product.price.toLocaleString(undefined, { minimumFractionDigits: 2 })} ${product.currency} · gift card`));
    buyBtn.append(label);
    buyBtn.addEventListener("click", () => chrome.runtime.sendMessage({ type: "buy", product }));
    closeBtn = el("button", "x", "×");
    closeBtn.title = "Hide";
    closeBtn.addEventListener("click", () => { buyBtn.remove(); closeBtn.remove(); });
    root.append(buyBtn, closeBtn);
    if (!host.isConnected) document.documentElement.append(host);
  }

  function showBlocked({ item, reasons }) {
    const shade = el("div", "shade");
    const panel = el("div", "panel");
    panel.setAttribute("role", "alertdialog");
    panel.setAttribute("aria-label", "Guardian blocked this payment");
    panel.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="M9.5 9.5l5 5"/><path d="M14.5 9.5l-5 5"/></svg>`;
    panel.append(el("h1", "", "Guardian blocked this payment"), el("p", "item", item ? `For: ${item}` : ""));
    const ul = el("ul");
    for (const r of [].concat(reasons || []).slice(0, 4)) ul.append(el("li", "", String(r)));
    const close = el("button", "", "Close");
    const done = () => { shade.remove(); document.removeEventListener("keydown", onKey, true); };
    const onKey = (e) => e.key === "Escape" && done();
    close.addEventListener("click", done);
    document.addEventListener("keydown", onKey, true);
    panel.append(ul, el("p", "safe", "Nothing was paid. Your money is safe."), close);
    shade.append(panel);
    root.append(shade);
    if (!host.isConnected) document.documentElement.append(host);
    host.style.inset = "0";
    close.focus();
    close.addEventListener("click", () => (host.style.inset = "auto 0 0 auto"), { once: true });
  }

  chrome.runtime.onMessage.addListener((msg) => {
    if (msg && msg.type === "blocked") showBlocked(msg);
  });

  showBuy();
  // Shops render late (single-page apps): look again a few times.
  let tries = 0;
  const t = setInterval(() => { if (buyBtn || ++tries > 10) return clearInterval(t); showBuy(); }, 1500);
})();
