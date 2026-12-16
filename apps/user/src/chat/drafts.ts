import { type ChatDraft, idempotencyKey, unwrap } from "@t7/api";
import { client } from "../api";

/** One key per draft: a retried confirm of the same draft is carried out only once. */
const keys = new Map<string, string>();

/** Sends the real request for a draft the user confirmed. */
export async function confirmDraft(d: ChatDraft): Promise<void> {
  const note = d.note ?? "";
  switch (d.kind) {
    case "transfer": {
      let key = keys.get(d.id);
      if (!key) keys.set(d.id, (key = idempotencyKey()));
      await unwrap(
        client.POST("/api/v1/transfer", {
          body: { fromWalletId: d.fromWalletId ?? "", toWalletId: d.toWalletId ?? "", currency: d.currency, amount: d.amount, note },
          params: { header: { "Idempotency-Key": key } },
        }),
      );
      return;
    }
    case "deposit":
      await unwrap(
        client.POST("/api/v1/wallets/{walletId}/deposit-requests", {
          params: { path: { walletId: d.walletId ?? "" } },
          body: { currency: d.currency, amount: d.amount, note },
        }),
      );
      return;
    case "withdraw":
      await unwrap(
        client.POST("/api/v1/wallets/{walletId}/withdraw-requests", {
          params: { path: { walletId: d.walletId ?? "" } },
          body: { currency: d.currency, amount: d.amount, note },
        }),
      );
      return;
    default: {
      // parseDraft only lets the three kinds through; never report an unsent action as done
      const unknown: never = d.kind;
      throw new Error(`unknown draft kind ${String(unknown)}`);
    }
  }
}

export const draftTitle: Record<ChatDraft["kind"], string> = {
  transfer: "Transfer",
  deposit: "Deposit request",
  withdraw: "Withdraw request",
};

export const draftDone: Record<ChatDraft["kind"], string> = {
  transfer: "Sent",
  deposit: "Request submitted",
  withdraw: "Request submitted",
};
