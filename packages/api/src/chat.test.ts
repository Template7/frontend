import { describe, expect, it } from "vitest";
import { type ChatEvent, parseDraft, parseSSE, sendChat } from "./chat";
import { ApiError, errorMessage, unwrap } from "./errors";

describe("parseSSE", () => {
  it("splits complete events and keeps the rest", () => {
    const { events, rest } = parseSSE('event: text\ndata: {"text":"a"}\n\nevent: done\ndata: {}\n\nevent: te');
    expect(events).toEqual([
      { event: "text", data: '{"text":"a"}' },
      { event: "done", data: "{}" },
    ]);
    expect(rest).toBe("event: te");
  });
});

function streamOf(chunks: string[]) {
  return new ReadableStream<Uint8Array>({
    start(c) {
      const enc = new TextEncoder();
      chunks.forEach((s) => c.enqueue(enc.encode(s)));
      c.close();
    },
  });
}

describe("sendChat", () => {
  it("streams events across chunk boundaries", async () => {
    const body = [
      'event: conversation\ndata: {"conversationId":"c1"}\n\nevent: text\nda',
      'ta: {"type":"text","text":"Hi"}\n\nevent: draft\ndata: {"type":"draft","id":"d1","kind":"transfer","fromWalletId":"w1","toWalletId":"w2","currency":"usd","amount":"5"}\n\n',
      "event: done\ndata: {}\n\n",
    ];
    let sent: RequestInit | undefined;
    const fetch = (async (_url: string, init: RequestInit) => {
      sent = init;
      return new Response(streamOf(body), { status: 200, headers: { "Content-Type": "text/event-stream" } });
    }) as unknown as typeof globalThis.fetch;
    const events: ChatEvent[] = [];
    await sendChat({ token: "t", message: "hi", conversationId: "c0", fetch, onEvent: (e) => events.push(e) });
    expect((sent?.headers as Record<string, string>).Authorization).toBe("Bearer t");
    expect(JSON.parse(sent?.body as string)).toEqual({ message: "hi", conversationId: "c0" });
    expect(events).toEqual([
      { type: "conversation", conversationId: "c1" },
      { type: "text", text: "Hi" },
      { type: "draft", draft: { id: "d1", kind: "transfer", fromWalletId: "w1", toWalletId: "w2", currency: "usd", amount: "5" } },
      { type: "done" },
    ]);
  });

  it("throws the chatbot's error before streaming", async () => {
    const fetch = (async () => new Response(JSON.stringify({ error: "too many messages" }), { status: 429 })) as unknown as typeof globalThis.fetch;
    await expect(sendChat({ token: "t", message: "hi", fetch, onEvent: () => {} })).rejects.toEqual(new ApiError(429, { message: "too many messages" }));
  });
});

describe("parseDraft", () => {
  const transfer = { id: "d1", kind: "transfer", fromWalletId: "w1", toWalletId: "w2", currency: "usd", amount: "12.50", note: "rent" };
  const deposit = { id: "d2", kind: "deposit", walletId: "w1", currency: "jpy", amount: "500" };

  it("accepts well-formed drafts", () => {
    expect(parseDraft(transfer)).toEqual(transfer);
    expect(parseDraft(deposit)).toEqual(deposit);
  });

  it.each([
    ["an unknown kind", { ...transfer, kind: "payout" }],
    ["an unknown currency", { ...transfer, currency: "btc" }],
    ["a number amount", { ...transfer, amount: 12.5 }],
    ["three decimals", { ...transfer, amount: "1.005" }],
    ["a zero amount", { ...transfer, amount: "0" }],
    ["jpy decimals", { ...deposit, amount: "1.5" }],
    ["a missing wallet", { ...deposit, walletId: "" }],
    ["a transfer to the same wallet", { ...transfer, toWalletId: "w1" }],
    ["a long note", { ...transfer, note: "x".repeat(256) }],
  ])("refuses %s", (_, d) => {
    expect(parseDraft(d as Record<string, unknown>)).toBeNull();
  });

  describe("admin drafts", () => {
    const approve = { id: "a1", kind: "approve", requestKind: "deposit", requestId: "r1", userId: "u1", username: "alice", walletId: "w1", currency: "usd", amount: "50" };
    const reject = { ...approve, id: "a2", kind: "reject", reason: "no bank transfer" };
    const status = { id: "a3", kind: "status", userId: "u2", username: "bob", status: "blocked", previousStatus: "activated" };

    it("accepts well-formed drafts", () => {
      expect(parseDraft(approve)).toEqual(approve);
      expect(parseDraft(reject)).toEqual(reject);
      expect(parseDraft(status)).toEqual(status);
    });

    it("keeps only the fields of the draft's kind", () => {
      expect(parseDraft({ ...status, type: "draft", amount: "1", reason: "x" })).toEqual(status);
    });

    it.each([
      ["a rejection without a reason", { ...reject, reason: "" }],
      ["a reason over 255 characters", { ...reject, reason: "x".repeat(256) }],
      ["an approval with a reason", { ...approve, reason: "ok" }],
      ["an unknown request kind", { ...approve, requestKind: "transfer" }],
      ["a missing request", { ...approve, requestId: "" }],
      ["a malformed shown amount", { ...approve, amount: "fifty" }],
      ["a non-string username", { ...approve, username: 7 }],
      ["an unknown status", { ...status, status: "deleted" }],
      ["an unchanged status", { ...status, previousStatus: "blocked" }],
      ["a missing user", { ...status, userId: "" }],
    ])("refuses %s", (_, d) => {
      expect(parseDraft(d as Record<string, unknown>)).toBeNull();
    });
  });

  it("turns a bad draft event into an error event", async () => {
    const events: ChatEvent[] = [];
    const body = 'event: draft\ndata: {"type":"draft","id":"d","kind":"payout","currency":"usd","amount":"1"}\n\n';
    await sendChat({ token: "t", message: "m", fetch: async () => new Response(body), onEvent: (e) => events.push(e) });
    expect(events).toEqual([{ type: "error", error: expect.stringContaining("can't use") }]);
  });
});

describe("429 Retry-After", () => {
  const limited = (retryAfter?: string) =>
    unwrap(Promise.resolve({
      error: { code: 1057, message: "too many requests, slow down" },
      response: new Response(null, { status: 429, headers: retryAfter ? { "Retry-After": retryAfter } : {} }),
    }));

  it("says how long to wait", async () => {
    const e = await limited("42").catch((e: unknown) => e);
    expect(e).toBeInstanceOf(ApiError);
    expect((e as ApiError).retryAfter).toBe(42);
    expect(errorMessage(e)).toBe("Too many requests. Try again in 42 seconds.");
  });

  it("rounds long waits to minutes, and falls back without the header", async () => {
    expect(errorMessage(await limited("900").catch((e: unknown) => e))).toBe("Too many attempts. Try again in 15 minutes.");
    expect(errorMessage(await limited().catch((e: unknown) => e))).toBe("Too many attempts. Wait a few minutes and try again.");
  });
});
