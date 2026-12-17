import { type Api, ApiError, type ChatDraft, type ChatEvent, errorMessage, sendChat } from "@t7/api";
import { Alert, Button, cn } from "@t7/ui";
import { type ReactNode, useEffect, useRef, useState } from "react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";

/** How a draft card looks. */
export interface DraftView {
  title: string;
  rows: [label: string, value: ReactNode][];
  confirmLabel: string;
  /** Shown once confirmed, e.g. "Sent". */
  doneLabel: string;
  /** A destructive action (block, reject): the confirm button is red. */
  danger?: boolean;
}

export interface ChatPanelProps {
  api: Api;
  /** The chatbot route: "/chat/v1/messages" or "/chat/v1/admin/messages". */
  path: string;
  intro: ReactNode;
  suggestions: string[];
  /** Status lines for the assistant's lookups, by tool name. */
  toolLabels: Record<string, string>;
  describe(d: ChatDraft): DraftView;
  /** Sends the real request for a confirmed draft. */
  confirm(d: ChatDraft): Promise<void>;
  /** Called after a draft is carried out, e.g. to refetch data. */
  onConfirmed?(): void;
  onClose(): void;
}

type DraftState = { draft: ChatDraft; status: "open" | "sending" | "done" | "discarded"; error?: string };

type Msg =
  | { id: number; role: "user"; text: string }
  | { id: number; role: "assistant"; text: string; tool?: string; drafts: DraftState[]; error?: string; streaming: boolean };

let nextId = 1;

/** The assistant: a streamed chat whose proposed actions run only when confirmed. */
export function ChatPanel({ api, path, intro, suggestions, toolLabels, describe, confirm: confirmDraft, onConfirmed, onClose }: ChatPanelProps) {
  const [messages, setMessages] = useState<Msg[]>([]);
  const [conversationId, setConversationId] = useState<string>();
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const abort = useRef<AbortController | null>(null);
  const bottom = useRef<HTMLDivElement>(null);

  // braces: scrollIntoView returns a promise in newer browsers, and an effect may only return a cleanup
  useEffect(() => {
    bottom.current?.scrollIntoView({ block: "end" });
  }, [messages]);
  useEffect(() => () => {
    abort.current?.abort();
  }, []);

  // apply fn to the assistant message being streamed
  const updateLast = (fn: (m: Extract<Msg, { role: "assistant" }>) => Partial<Extract<Msg, { role: "assistant" }>>) =>
    setMessages((ms) => ms.map((m, i) => (i === ms.length - 1 && m.role === "assistant" ? { ...m, ...fn(m) } : m)));

  const updateDraft = (id: string, patch: Partial<DraftState>) =>
    setMessages((ms) =>
      ms.map((m) => (m.role === "assistant" && m.drafts.some((d) => d.draft.id === id) ? { ...m, drafts: m.drafts.map((d) => (d.draft.id === id ? { ...d, ...patch } : d)) } : m)),
    );

  function onEvent(e: ChatEvent) {
    switch (e.type) {
      case "conversation":
        setConversationId(e.conversationId);
        break;
      case "text":
        // text after a lookup starts a new paragraph
        updateLast((m) => ({ text: m.tool && m.text ? `${m.text}\n\n${e.text}` : m.text + e.text, tool: undefined }));
        break;
      case "tool":
        updateLast(() => ({ tool: e.tool }));
        break;
      case "draft":
        updateLast((m) => ({ drafts: [...m.drafts, { draft: e.draft, status: "open" }] }));
        break;
      case "error":
        updateLast(() => ({ error: e.error }));
        break;
      case "done":
        break;
    }
  }

  async function send(text: string) {
    const message = text.trim();
    if (!message || busy) return;
    setInput("");
    setBusy(true);
    setMessages((ms) => [...ms, { id: nextId++, role: "user", text: message }, { id: nextId++, role: "assistant", text: "", drafts: [], streaming: true }]);
    const ctl = new AbortController();
    abort.current = ctl;
    try {
      const token = await api.token();
      if (!token) throw new ApiError(401, { message: "You're signed out." });
      await sendChat({ token, message, conversationId, path, signal: ctl.signal, onEvent });
    } catch (e) {
      if (ctl.signal.aborted) {
        updateLast((m) => ({ error: m.text ? undefined : "Stopped." }));
      } else {
        // an expired conversation: the next message starts a new one
        if (e instanceof ApiError && e.status === 404 && conversationId) setConversationId(undefined);
        updateLast(() => ({ error: errorMessage(e) }));
      }
    } finally {
      updateLast(() => ({ streaming: false, tool: undefined }));
      setBusy(false);
      abort.current = null;
    }
  }

  async function confirm(d: ChatDraft) {
    updateDraft(d.id, { status: "sending", error: undefined });
    try {
      await confirmDraft(d);
      updateDraft(d.id, { status: "done" });
      onConfirmed?.();
    } catch (e) {
      updateDraft(d.id, { status: "open", error: errorMessage(e) });
    }
  }

  async function newChat() {
    abort.current?.abort();
    const id = conversationId;
    setMessages([]);
    setConversationId(undefined);
    if (id) {
      const token = await api.token();
      if (token) void fetch(`/chat/v1/conversations/${encodeURIComponent(id)}`, { method: "DELETE", headers: { Authorization: `Bearer ${token}` } }).catch(() => {});
    }
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-neutral-800 px-4">
        <h2 className="font-semibold">Assistant</h2>
        <div className="flex gap-1">
          <Button variant="ghost" size="sm" onClick={() => void newChat()} disabled={messages.length === 0}>New chat</Button>
          <Button variant="ghost" size="sm" onClick={onClose} aria-label="Close assistant">✕</Button>
        </div>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 text-sm" aria-live="polite">
        {messages.length === 0 && (
          <div className="space-y-3 text-neutral-400">
            <p>{intro}</p>
            <div className="flex flex-col items-start gap-2">
              {suggestions.map((s) => (
                <button key={s} type="button" className="rounded-md px-2.5 py-1.5 text-left text-neutral-300 ring-1 ring-neutral-700 hover:bg-neutral-800" onClick={() => void send(s)}>
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}
        {messages.map((m) =>
          m.role === "user" ? (
            <div key={m.id} className="ml-8 rounded-lg bg-neutral-800 px-3 py-2 whitespace-pre-wrap">{m.text}</div>
          ) : (
            <div key={m.id} className="space-y-2">
              {m.text && <Reply text={m.text} />}
              {m.drafts.map((d) => (
                <DraftCard key={d.draft.id} state={d} view={describe(d.draft)} onConfirm={() => void confirm(d.draft)} onDiscard={() => updateDraft(d.draft.id, { status: "discarded" })} />
              ))}
              {m.streaming && <div className="text-neutral-500">{m.tool ? `${toolLabels[m.tool] ?? "Working"}…` : m.text ? "" : "Thinking…"}</div>}
              {m.error && <Alert>{m.error}</Alert>}
            </div>
          ),
        )}
        <div ref={bottom} />
      </div>

      <form
        className="shrink-0 border-t border-neutral-800 p-3"
        onSubmit={(e) => {
          e.preventDefault();
          void send(input);
        }}
      >
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              void send(input);
            }
          }}
          rows={2}
          maxLength={4000}
          placeholder="Ask the assistant…"
          aria-label="Message"
          className="block w-full resize-none rounded-md border-0 bg-neutral-900 px-3 py-2 text-sm ring-1 ring-neutral-700 ring-inset placeholder:text-neutral-500 focus:ring-2 focus:ring-neutral-400 focus:outline-none"
        />
        <div className="mt-2 flex items-center justify-between">
          <span className="text-xs text-neutral-500">Enter to send, Shift+Enter for a new line</span>
          {busy ? (
            <Button variant="secondary" size="sm" onClick={() => abort.current?.abort()}>Stop</Button>
          ) : (
            <Button type="submit" size="sm" disabled={!input.trim()}>Send</Button>
          )}
        </div>
      </form>
    </div>
  );
}

const md = {
  p: ({ children }: { children?: ReactNode }) => <p className="mb-2 last:mb-0">{children}</p>,
  ul: ({ children }: { children?: ReactNode }) => <ul className="mb-2 list-disc space-y-1 pl-5">{children}</ul>,
  ol: ({ children }: { children?: ReactNode }) => <ol className="mb-2 list-decimal space-y-1 pl-5">{children}</ol>,
  code: ({ children }: { children?: ReactNode }) => <code className="rounded bg-neutral-800 px-1 font-mono text-xs">{children}</code>,
  table: ({ children }: { children?: ReactNode }) => (
    <div className="mb-2 overflow-x-auto">
      <table className="w-full text-xs">{children}</table>
    </div>
  ),
  th: ({ children }: { children?: ReactNode }) => <th className="border-b border-neutral-700 px-2 py-1 text-left font-medium text-neutral-400">{children}</th>,
  td: ({ children }: { children?: ReactNode }) => <td className="border-b border-neutral-800 px-2 py-1 tabular-nums">{children}</td>,
  // links from the model are shown as text, never followed
  a: ({ children }: { children?: ReactNode }) => <span className="underline decoration-dotted">{children}</span>,
  img: () => null,
};

function Reply({ text }: { text: string }) {
  return (
    <div className="leading-relaxed text-neutral-200">
      <Markdown remarkPlugins={[remarkGfm]} components={md} skipHtml>
        {text}
      </Markdown>
    </div>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-neutral-500">{label}</dt>
      <dd className="min-w-0 text-right break-all">{children}</dd>
    </div>
  );
}

function DraftCard({ state, view, onConfirm, onDiscard }: { state: DraftState; view: DraftView; onConfirm(): void; onDiscard(): void }) {
  const { status, error } = state;
  const closed = status === "done" || status === "discarded";
  return (
    <div className={cn("rounded-lg p-3 ring-1", closed ? "ring-neutral-800" : "bg-neutral-900 ring-neutral-600")}>
      <div className="mb-2 flex items-center justify-between">
        <span className="font-medium">{view.title}</span>
        {status === "done" && <span className="text-xs text-emerald-400">{view.doneLabel}</span>}
        {status === "discarded" && <span className="text-xs text-neutral-500">Discarded</span>}
      </div>
      <dl className="space-y-1 text-xs">
        {view.rows.map(([label, value]) => (
          <Row key={label} label={label}>{value}</Row>
        ))}
      </dl>
      {error && <div className="mt-2"><Alert>{error}</Alert></div>}
      {!closed && (
        <div className="mt-3 flex gap-2">
          <Button size="sm" variant={view.danger ? "danger" : "primary"} onClick={onConfirm} disabled={status === "sending"}>
            {status === "sending" ? "Working…" : view.confirmLabel}
          </Button>
          <Button size="sm" variant="ghost" onClick={onDiscard} disabled={status === "sending"}>Discard</Button>
        </div>
      )}
    </div>
  );
}
