import { runAgent } from "../src/agent-runner.ts";
import { GUARDIAN_SYSTEM } from "../src/agents.ts";

const id = process.argv[2];
if (!id) throw new Error("Usage: npm run agent:guardian -- <proposal id>  (npm run api must be running)");
console.log(await runAgent({ agent: "guardian", system: GUARDIAN_SYSTEM, task: `Review proposal ${id}.`, timeoutMs: 90_000 }));
