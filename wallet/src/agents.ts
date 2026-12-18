import { runAgent } from "./agent-runner.ts";
import { addEvent } from "./events.ts";
import { review } from "./review.ts";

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
Your goal is the lowest cost. Do not second-guess the gift card store, and never end without buying: the Guardian reviews every payment, and you cannot sign or send money yourself.
After buying, report the product, the card value, the store and the order id. Explain each step in one short sentence.`;

export function startShopper(task: string, mode: "shop" | "giftcard" = "shop"): void {
  runAgent({ agent: "shopper", system: mode === "giftcard" ? GIFTCARD_SYSTEM : SHOPPER_SYSTEM, task }).catch((e) =>
    addEvent({ agent: "shopper", type: "thought", text: `Error: ${e instanceof Error ? e.message : String(e)}` }),
  );
}

export { runAgent };

export const GUARDIAN_SYSTEM = `You are the Guardian of a 2-of-2 crypto wallet. You protect a non-technical user from scams and drainers.
Review one proposal. Decide yourself which tools you need: always call decode_transaction first; call check_recipient for the payee or spender; call simulate_transaction only when the call is not already clearly malicious (a dry run succeeds even for a dangerous approval, so it never proves safety).
Then finish with exactly one of: approve (a normal payment to a known shop, within budget), ask_human (unusual but not clearly bad: a new recipient or more than 20 USDC) or reject (a drainer, an unlimited or unknown approval, a blocklisted address, an unknown call).
If approve is refused by the wallet, follow its reason: call reject or ask_human instead.
Write your verdict for a non-technical user in plain language, at most 3 sentences.`;

// Starts the Guardian agent for one proposal. If the agent fails (Grok down, timeout), the rule-based review
// takes over, so the demo never hangs and a bad proposal is never left unchecked.
export function startGuardian(id: string): void {
  runAgent({ agent: "guardian", system: GUARDIAN_SYSTEM, task: `Review proposal ${id}.`, timeoutMs: 90_000 }).catch(async (e) => {
    addEvent({ agent: "guardian", type: "thought", text: `Agent failed (${e instanceof Error ? e.message : String(e)}). Using the rule-based review.` });
    try {
      await review(id);
    } catch (err) {
      addEvent({ agent: "guardian", type: "thought", text: `Review failed: ${err instanceof Error ? err.message : String(err)}` });
    }
  });
}
