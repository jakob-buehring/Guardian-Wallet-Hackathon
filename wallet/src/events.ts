// In-memory live feed for the app: what the agents think and which tools they call.
export type AgentEvent = {
  index: number;
  at: string;
  agent: "shopper" | "guardian" | "human" | "system";
  type: "thought" | "tool_call" | "tool_result" | "verdict" | "wallet";
  text: string;
  data?: unknown;
};

const events: AgentEvent[] = [];
const MAX_EVENTS = 1000;
let counter = 0;

export function addEvent(e: Omit<AgentEvent, "index" | "at">): AgentEvent {
  const event: AgentEvent = { ...e, index: counter++, at: new Date().toISOString() };
  events.push(event);
  if (events.length > MAX_EVENTS) events.shift();
  return event;
}

// `since` = the last index the client has seen; returns only newer events.
export function listEvents(since?: number): AgentEvent[] {
  return since === undefined || Number.isNaN(since) ? events.slice() : events.filter((e) => e.index > since);
}
