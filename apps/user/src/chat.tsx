import { type ChatDraft, idempotencyKey, unwrap } from "@t7/api";
import { ChatPanel, type DraftView } from "@t7/chat";
import { formatAmount, shortId } from "@t7/ui";
import { useQueryClient } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { api, client } from "./api";

/** One key per draft: a retried confirm of the same transfer is carried out only once. */
const keys = new Map<string, string>();

async function confirm(d: ChatDraft): Promise<void> {
  const body = { currency: d.currency ?? "", amount: d.amount ?? "", note: d.note ?? "" };
  switch (d.kind) {
    case "transfer": {
      let key = keys.get(d.id);
      if (!key) keys.set(d.id, (key = idempotencyKey()));
      await unwrap(
        client.POST("/api/v1/transfer", {
          body: { ...body, fromWalletId: d.fromWalletId ?? "", toWalletId: d.toWalletId ?? "" },
          params: { header: { "Idempotency-Key": key } },
        }),
      );
      return;
    }
    case "deposit":
      await unwrap(client.POST("/api/v1/wallets/{walletId}/deposit-requests", { params: { path: { walletId: d.walletId ?? "" } }, body }));
      return;
    case "withdraw":
      await unwrap(client.POST("/api/v1/wallets/{walletId}/withdraw-requests", { params: { path: { walletId: d.walletId ?? "" } }, body }));
      return;
    default:
      throw new Error(`can't carry out a ${d.kind} draft here`);
  }
}

function describe(d: ChatDraft): DraftView {
  const amount: [string, ReactNode] = ["Amount", <span className="text-sm font-semibold tabular-nums">{formatAmount(d.amount, d.currency)}</span>];
  const note: [string, ReactNode][] = d.note ? [["Note", d.note]] : [];
  if (d.kind === "transfer") {
    return {
      title: "Transfer",
      // the full destination id: a transfer can't be undone
      rows: [amount, ["From", <span className="font-mono">{shortId(d.fromWalletId)}</span>], ["To", <span className="font-mono">{d.toWalletId}</span>], ...note],
      confirmLabel: "Confirm transfer",
      doneLabel: "Sent",
    };
  }
  return {
    title: d.kind === "withdraw" ? "Withdraw request" : "Deposit request",
    rows: [amount, ["Wallet", <span className="font-mono">{shortId(d.walletId)}</span>], ...note],
    confirmLabel: "Submit request",
    doneLabel: "Request submitted",
  };
}

const toolLabels = {
  list_wallets: "Checking your wallets",
  get_wallet_history: "Reading wallet history",
  list_requests: "Looking up your requests",
  draft_transfer: "Preparing a transfer",
  draft_deposit_request: "Preparing a deposit request",
  draft_withdraw_request: "Preparing a withdraw request",
};

export function UserChat({ onClose }: { onClose(): void }) {
  const queryClient = useQueryClient();
  return (
    <ChatPanel
      api={api}
      path="/chat/v1/messages"
      intro="Ask about your wallets, balances and requests. I can also prepare a transfer or a deposit or withdraw request. You confirm it before anything is sent."
      suggestions={["How much do I have in each currency?", "Show my last 5 transactions", "Do I have any pending requests?"]}
      toolLabels={toolLabels}
      describe={describe}
      confirm={confirm}
      onConfirmed={() => void queryClient.invalidateQueries()}
      onClose={onClose}
    />
  );
}
