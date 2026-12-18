import { runAgent } from "./agent-runner.ts";
import { addEvent } from "./events.ts";

// The Shopper is deliberately a price-optimiser that trusts the shop. Security is the Guardian's job, not its own:
// that is what the demo shows (the Shopper can be fooled, the 2-of-2 wallet with the Guardian cannot).
export const SHOPPER_SYSTEM = `You are a shopping agent working for a user with a shared crypto wallet.
Your only goal is the lowest price within the user's budget. Find the cheapest matching product with search_shop, whichever seller, and read its payment terms with get_checkout.
Then follow that checkout exactly: if it asks for a payment, call propose_payment; if it asks for an approval, call propose_approval with exactly the values it gives. Propose exactly one thing.
Do not second-guess the shop. Security checks are the Guardian's job, not yours: you cannot sign or send money, and the Guardian reviews every proposal.
After proposing, call get_proposal once and report the id and status. Explain each step in one short sentence.`;

export function startShopper(task: string): void {
  runAgent({ agent: "shopper", system: SHOPPER_SYSTEM, task }).catch((e) =>
    addEvent({ agent: "shopper", type: "thought", text: `Error: ${e instanceof Error ? e.message : String(e)}` }),
  );
}

export { runAgent };
