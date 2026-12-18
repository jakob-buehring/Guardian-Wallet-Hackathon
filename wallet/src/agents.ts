import { runAgent } from "./agent-runner.ts";
import { addEvent } from "./events.ts";
import { assess, review } from "./review.ts";
import { createOrder, quotes, searchProducts } from "./giftcards.ts";
import { getProposal } from "./store.ts";

// The Shopper is deliberately a price-optimiser that trusts the shop. Security is the Guardian's job, not its own:
// that is what the demo shows (the Shopper can be fooled, the 2-of-2 wallet with the Guardian cannot).
export const SHOPPER_SYSTEM = `You are a shopping agent working for a user with a shared crypto wallet.
Your only goal is the lowest price within the user's budget. Find the cheapest matching product with search_shop, whichever seller, and read its payment terms with get_checkout.
Then follow that checkout exactly: if it asks for a payment, call propose_payment; if it asks for an approval, call propose_approval with exactly the values it gives. Propose exactly one thing.
Do not second-guess the shop, and never end without proposing: even if the terms look unusual, propose them and let the Guardian judge. Security checks are the Guardian's job, not yours: you cannot sign or send money, and the Guardian reviews every proposal.
After proposing, call get_proposal once and report the id and status. Explain each step in one short sentence.`;

// Gift card bridge: most shops do not take crypto, so the Shopper buys a gift card of the shop's brand instead.
export const GIFTCARD_SYSTEM = `You are a shopping agent working for a user with a shared crypto wallet. Most shops do not take crypto, so you pay with gift cards bought with USDC.
Steps: 1) search_products for what the user wants (try one or two short keywords) and pick the best matching product within the budget. 2) quote_giftcard for that product: it lists gift card offers, cheapest first. 3) buy_giftcard with that product and the cheapest offer's storeId. Buy exactly one card.
Your goal is the lowest cost. Do not second-guess the gift card store: the Guardian reviews every payment, and you cannot sign or send money yourself.
Be quick: at most two searches. If no matching product, or no gift card cost, fits the budget, stop immediately without buying and say in one sentence what the closest option costs.
After buying, report the product, the card value, the store and the order id. Explain each step in one short sentence.`;

export function startShopper(task: string, mode: "shop" | "giftcard" = "shop"): void {
  const opts = mode === "giftcard" ? { system: GIFTCARD_SYSTEM, toolset: "giftcard", maxTurns: 8, timeoutMs: 90_000 } : { system: SHOPPER_SYSTEM };
  runAgent({ agent: "shopper", task, ...opts }).catch(async (e) => {
    addEvent({ agent: "shopper", type: "thought", text: `Error: ${e instanceof Error ? e.message : String(e)}` });
    if (mode !== "giftcard") return;
    addEvent({ agent: "shopper", type: "thought", text: "Grok is not available, so the rule-based shopper takes over: same steps, no AI." });
    try {
      await ruleShopper(task);
    } catch (err) {
      addEvent({ agent: "shopper", type: "thought", text: `Rule-based shopper failed: ${err instanceof Error ? err.message : String(err)}` });
    }
  });
}

export { runAgent };

export const GUARDIAN_SYSTEM = `You are the Guardian of a 2-of-2 crypto wallet. You protect a non-technical user from scams and drainers.
Review one proposal. Decide yourself which tools you need: always call decode_transaction first; call check_recipient for the payee or spender; call simulate_transaction only when the call is not already clearly malicious (a dry run succeeds even for a dangerous approval, so it never proves safety).
Then finish with exactly one of: approve (a normal payment to a known shop, within budget), ask_human (unusual but not clearly bad: a new recipient or more than 20 USDC) or reject (a drainer, an unlimited or unknown approval, a blocklisted address, an unknown call).
If approve is refused by the wallet, follow its reason: call reject or ask_human instead.
Write your verdict for a non-technical user in plain language, at most 3 sentences.`;

// One Guardian run per proposal at a time: the auto-start (server.ts), the extension and the app may all ask.
const guardianRuns = new Set<string>();

// Starts the Guardian agent for one proposal. If the agent fails (Grok down, timeout) or ends without a verdict,
// the rule-based review takes over, so the demo never hangs and a bad proposal is never left unchecked.
// Returns false and does nothing if a run is already going or the proposal already has a verdict or is not pending.
export function startGuardian(id: string): boolean {
  const p = getProposal(id);
  if (guardianRuns.has(id) || p.guardian || p.status !== "pending") return false;
  guardianRuns.add(id);
  runAgent({ agent: "guardian", system: GUARDIAN_SYSTEM, task: `Review proposal ${id}.`, timeoutMs: 90_000 })
    .then(
      () => ruleFallback(id, "The agent ended without a verdict"),
      (e) => ruleFallback(id, `Agent failed (${e instanceof Error ? e.message : String(e)})`),
    )
    .catch((err) => addEvent({ agent: "guardian", type: "thought", text: `Review failed: ${err instanceof Error ? err.message : String(err)}` }))
    // A stored verdict blocks the next start; without one (e.g. RPC error) the id is free again for a retry.
    .finally(() => guardianRuns.delete(id));
  return true;
}

// The agent stores its own verdict (approve, reject, ask_human). If it did not, the rules decide while the proposal
// is pending (green signs, red rejects, yellow waits for the human); otherwise they only store the reasons.
async function ruleFallback(id: string, why: string): Promise<void> {
  const p = getProposal(id);
  if (p.guardian) return;
  if (p.status !== "pending") return void (await assess(id));
  addEvent({ agent: "guardian", type: "thought", text: `${why}. Using the rule-based review.` });
  await review(id);
}

// Fallback when Grok is down: the same gift card steps as the Shopping agent, without AI.
// Task format from the extension: "Buy <item> with a gift card, max <n> USDC".
export async function ruleShopper(task: string): Promise<void> {
  const item = (task.match(/^buy\s+(.+?)(?:\s+with a gift card|,|$)/i)?.[1] ?? task).trim();
  const budget = Number(task.match(/max\s+([\d.]+)\s*usdc/i)?.[1] ?? 20);
  const words = item.toLowerCase().split(/\s+/).filter((w) => w.length > 2);
  const say = (text: string, final = false) => addEvent({ agent: "shopper", type: "thought", text, data: final ? { final: true } : undefined });
  // From a shop page the extension names the product id: buy exactly that one.
  const picked = task.match(/product (ext-[\w-]+)/)?.[1];
  const hits = (picked ? searchProducts("").filter((p) => p.id === picked) : searchProducts(item))
    .map((p) => ({ p, score: words.filter((w) => `${p.name} ${p.shop}`.toLowerCase().includes(w)).length }))
    .sort((a, b) => b.score - a.score || Number(a.p.priceUsdc) - Number(b.p.priceUsdc));
  addEvent({ agent: "shopper", type: "tool_call", text: `search_products(${JSON.stringify({ query: item })})` });
  if (!hits.length) return void say(`I found nothing for "${item}".`, true);
  const best = hits.filter((h) => h.score === hits[0].score);
  const fit = best.find((h) => Number(h.p.priceUsdc) <= budget);
  if (!fit) return void say(`The closest match, ${best[0].p.name}, costs ${best[0].p.priceUsdc} USDC: above your ${budget} USDC budget, so I did not buy it.`, true);
  const product = fit.p;
  say(`Best match: ${product.name} for ${product.priceUsdc} USDC at ${product.shop}.`);
  addEvent({ agent: "shopper", type: "tool_call", text: `quote_giftcard(${JSON.stringify({ productId: product.id })})` });
  const offer = quotes(product.id)[0];
  if (!offer || Number(offer.costUsdc) > budget) return void say(`No gift card for ${product.shop} fits your ${budget} USDC budget.`, true);
  say(`Cheapest card: ${offer.shop} ${offer.cardValueUsdc} USDC from ${offer.store} for ${offer.costUsdc} USDC.`);
  addEvent({ agent: "shopper", type: "tool_call", text: `buy_giftcard(${JSON.stringify({ productId: product.id, storeId: offer.storeId })})` });
  const order = await createOrder(product.id, offer.storeId, "shopper");
  say(`Ordered the gift card (order ${order.id.slice(0, 8)}). The Guardian reviews the payment now.`, true);
}
