import { describe, expect, it } from "vitest";
import { type ChatEvent, parseSSE, sendChat } from "./chat";
import { ApiError } from "./errors";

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
      'ta: {"type":"text","text":"Hi"}\n\nevent: draft\ndata: {"type":"draft","id":"d1","kind":"transfer","currency":"usd","amount":"5"}\n\n',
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
      { type: "draft", draft: { id: "d1", kind: "transfer", currency: "usd", amount: "5" } },
      { type: "done" },
    ]);
  });

  it("throws the chatbot's error before streaming", async () => {
    const fetch = (async () => new Response(JSON.stringify({ error: "too many messages" }), { status: 429 })) as unknown as typeof globalThis.fetch;
    await expect(sendChat({ token: "t", message: "hi", fetch, onEvent: () => {} })).rejects.toEqual(new ApiError(429, { message: "too many messages" }));
  });
});
