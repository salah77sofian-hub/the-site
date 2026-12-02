import type { UIMessage } from "ai";

/** Only server-persisted assistant turns are trusted; the caller supplies one new user turn. */
export function appendUserTurn(history: UIMessage[], submitted: UIMessage[]): UIMessage[] {
  const latest = submitted.at(-1);
  if (!latest || latest.role !== "user") throw new Error("A new user message is required.");
  if (latest.parts.some((part) => part.type !== "text" && part.type !== "file")) {
    throw new Error("Unsupported user message.");
  }
  if (history.some((message) => message.id === latest.id))
    throw new Error("Message already submitted.");
  return [...history, latest];
}
