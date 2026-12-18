import { runAgent } from "../src/agent-runner.ts";
import { SHOPPER_SYSTEM } from "../src/agents.ts";

const task = process.argv.slice(2).join(" ").trim();
if (!task) throw new Error('Usage: npm run agent:shopper -- "Buy printer paper, max 20 USDC"  (npm run api must be running)');
const answer = await runAgent({ agent: "shopper", system: SHOPPER_SYSTEM, task });
console.log(answer);
