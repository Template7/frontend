import { ApiError } from "./errors";

/**
 * An action the assistant proposes. Nothing happens until the person confirms it.
 * User kinds: transfer, deposit, withdraw. Admin kinds: approve, reject, status.
 */
export interface ChatDraft {
  id: string;
  kind: "transfer" | "deposit" | "withdraw" | "approve" | "reject" | "status";
  fromWalletId?: string;
  toWalletId?: string;
  walletId?: string;
  currency?: string;
  amount?: string;
  note?: string;
  /** approve / reject: the request reviewed */
  requestKind?: "deposit" | "withdraw";
  requestId?: string;
  userId?: string;
  username?: string;
  /** status: the new account status, and the current one */
  status?: string;
  previousStatus?: string;
  /** reject: shown to the user */
  reason?: string;
}

/** What the chatbot streams back for one message. */
export type ChatEvent =
  | { type: "conversation"; conversationId: string }
  | { type: "text"; text: string }
  | { type: "tool"; tool: string }
  | { type: "draft"; draft: ChatDraft }
  | { type: "done" }
  | { type: "error"; error: string };

/** Splits a server-sent-events buffer into complete events and the unfinished rest. */
export function parseSSE(buffer: string): { events: { event: string; data: string }[]; rest: string } {
  const events: { event: string; data: string }[] = [];
  const blocks = buffer.replace(/\r\n/g, "\n").split("\n\n");
  const rest = blocks.pop() ?? "";
  for (const block of blocks) {
    let event = "message";
    const data: string[] = [];
    for (const line of block.split("\n")) {
      if (line.startsWith("event:")) event = line.slice(6).trim();
      else if (line.startsWith("data:")) data.push(line.slice(5).replace(/^ /, ""));
    }
    if (data.length) events.push({ event, data: data.join("\n") });
  }
  return { events, rest };
}

function toChatEvent(event: string, data: string): ChatEvent | null {
  let d: Record<string, unknown>;
  try {
    d = JSON.parse(data) as Record<string, unknown>;
  } catch {
    return null;
  }
  switch (event) {
    case "conversation":
      return { type: "conversation", conversationId: String(d.conversationId ?? "") };
    case "text":
      return { type: "text", text: String(d.text ?? "") };
    case "tool":
      return { type: "tool", tool: String(d.tool ?? "") };
    case "draft": {
      const { type: _t, ...draft } = d;
      return { type: "draft", draft: draft as unknown as ChatDraft };
    }
    case "done":
      return { type: "done" };
    case "error":
      return { type: "error", error: String(d.error ?? "something went wrong") };
    default:
      return null;
  }
}

export interface SendChatOptions {
  /** The current access token (see Api.token). */
  token: string;
  message: string;
  conversationId?: string;
  /** "/chat/v1/messages" (default) or "/chat/v1/admin/messages". */
  path?: string;
  baseUrl?: string;
  signal?: AbortSignal;
  fetch?: typeof globalThis.fetch;
  onEvent(e: ChatEvent): void;
}

/**
 * Sends one message to the chatbot and calls onEvent for each streamed event.
 * Throws ApiError when the chatbot refuses the request before streaming (its body is `{error}`).
 */
export async function sendChat({ token, message, conversationId, path = "/chat/v1/messages", baseUrl = "", signal, fetch = globalThis.fetch, onEvent }: SendChatOptions): Promise<void> {
  const res = await fetch(`${baseUrl}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ message, ...(conversationId ? { conversationId } : {}) }),
    signal,
  });
  if (!res.ok || !res.body) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new ApiError(res.status, { message: body.error || (res.status === 404 || res.status >= 502 ? "The assistant isn't available right now." : undefined) });
  }
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    const parsed = parseSSE(buffer + value);
    buffer = parsed.rest;
    for (const { event, data } of parsed.events) {
      const e = toChatEvent(event, data);
      if (e) onEvent(e);
    }
  }
}
