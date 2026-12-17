import { ApiError } from "./errors";

const CURRENCIES = ["usd", "ntd", "jpy", "cny"];
const AMOUNT = /^\d{1,12}(\.\d{1,2})?$/;
const MAX_NOTE = 255;
const MAX_REASON = 255; // the backend's limit on a rejection reason
const REQUEST_KINDS = ["deposit", "withdraw"];
const STATUSES = ["initialized", "activated", "blocked"];

const str = (v: unknown): v is string => typeof v === "string" && v !== "";
const optStr = (v: unknown): v is string | undefined => v === undefined || typeof v === "string";
const money = (currency: unknown, amount: unknown): currency is string =>
  str(currency) && CURRENCIES.includes(currency) && str(amount) && AMOUNT.test(amount) && Number(amount) > 0 &&
  !(currency === "jpy" && amount.includes("."));
/** Copies the optional display strings that are present (all must be strings). */
function extras(d: Record<string, unknown>, keys: string[]): Record<string, string> | null {
  const out: Record<string, string> = {};
  for (const k of keys) {
    if (!optStr(d[k])) return null;
    if (d[k]) out[k] = d[k] as string;
  }
  return out;
}

/**
 * Checks a draft from the chatbot. It is model output: anything the app can't
 * send exactly as shown is refused rather than guessed at. Only the fields of
 * the draft's kind are kept.
 */
export function parseDraft(d: Record<string, unknown>): ChatDraft | null {
  const { id, kind } = d;
  if (!str(id) || !str(kind)) return null;
  switch (kind) {
    case "transfer":
    case "deposit":
    case "withdraw": {
      const { fromWalletId, toWalletId, walletId, currency, amount, note } = d;
      if (!money(currency, amount)) return null;
      if (note !== undefined && (typeof note !== "string" || note.length > MAX_NOTE)) return null;
      const base = { id, currency, amount: amount as string, ...(note ? { note } : {}) };
      if (kind === "transfer") {
        if (!str(fromWalletId) || !str(toWalletId) || fromWalletId === toWalletId) return null;
        return { ...base, kind, fromWalletId, toWalletId };
      }
      if (!str(walletId)) return null;
      return { ...base, kind, walletId };
    }
    case "approve":
    case "reject": {
      const { requestKind, requestId, reason, currency, amount } = d;
      if (!str(requestKind) || !REQUEST_KINDS.includes(requestKind) || !str(requestId)) return null;
      if (kind === "reject" && (!str(reason) || [...reason].length > MAX_REASON)) return null;
      if (kind === "approve" && reason !== undefined) return null;
      // amount and currency are only shown, but must look like money when present
      if ((currency !== undefined || amount !== undefined) && !money(currency, amount)) return null;
      const shown = extras(d, ["userId", "username", "walletId", "currency", "amount"]);
      if (!shown) return null;
      return { id, kind, requestKind: requestKind as "deposit" | "withdraw", requestId, ...shown, ...(kind === "reject" ? { reason: reason as string } : {}) };
    }
    case "status": {
      const { userId, status, previousStatus } = d;
      if (!str(userId) || !str(status) || !STATUSES.includes(status)) return null;
      if (previousStatus !== undefined && (!str(previousStatus) || !STATUSES.includes(previousStatus) || previousStatus === status)) return null;
      const shown = extras(d, ["username"]);
      if (!shown) return null;
      return { id, kind, userId, status, ...(previousStatus ? { previousStatus } : {}), ...shown };
    }
    default:
      return null;
  }
}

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
      const draft = parseDraft(d);
      return draft
        ? { type: "draft", draft }
        : { type: "error", error: "The assistant prepared an action the app can't use. Ask it again." };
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
