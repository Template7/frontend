import { type ChatDraft, unwrap } from "@t7/api";
import { ChatPanel, type DraftView } from "@t7/chat";
import { formatAmount, shortId } from "@t7/ui";
import { useQueryClient } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { api, client } from "./api";

async function confirm(d: ChatDraft): Promise<void> {
  const requestId = d.requestId ?? "";
  const reason = d.reason ?? "";
  switch (`${d.kind}:${d.requestKind ?? ""}`) {
    case "approve:deposit":
      await unwrap(client.POST("/admin/v1/deposit-requests/{requestId}/approve", { params: { path: { requestId } } }));
      return;
    case "approve:withdraw":
      await unwrap(client.POST("/admin/v1/withdraw-requests/{requestId}/approve", { params: { path: { requestId } } }));
      return;
    case "reject:deposit":
      await unwrap(client.POST("/admin/v1/deposit-requests/{requestId}/reject", { params: { path: { requestId } }, body: { reason } }));
      return;
    case "reject:withdraw":
      await unwrap(client.POST("/admin/v1/withdraw-requests/{requestId}/reject", { params: { path: { requestId } }, body: { reason } }));
      return;
  }
  if (d.kind === "status" && (d.status === "activated" || d.status === "blocked" || d.status === "initialized")) {
    await unwrap(client.PUT("/admin/v1/users/{userId}/status", { params: { path: { userId: d.userId ?? "" } }, body: { status: d.status } }));
    return;
  }
  throw new Error(`can't carry out a ${d.kind} draft here`);
}

const who = (d: ChatDraft): ReactNode => (
  <>
    {d.username || "—"} <span className="font-mono text-neutral-500">{shortId(d.userId)}</span>
  </>
);

function describe(d: ChatDraft): DraftView {
  if (d.kind === "status") {
    return {
      title: d.status === "blocked" ? "Block account" : d.status === "activated" ? "Activate account" : "Set account status",
      rows: [["User", who(d)], ["Status", `${d.previousStatus ?? "?"} → ${d.status}`], ...(d.status === "blocked" ? [["Effect", "Signs them out everywhere"] as [string, ReactNode]] : [])],
      confirmLabel: d.status === "blocked" ? "Block" : "Set status",
      doneLabel: "Done",
      danger: d.status === "blocked",
    };
  }
  const reject = d.kind === "reject";
  const what = d.requestKind === "withdraw" ? "withdrawal" : "deposit";
  return {
    title: `${reject ? "Reject" : "Approve"} ${what}`,
    rows: [
      ["Amount", <span className="text-sm font-semibold tabular-nums">{formatAmount(d.amount, d.currency)}</span>],
      ["User", who(d)],
      ["Wallet", <span className="font-mono">{shortId(d.walletId)}</span>],
      ["Request", <span className="font-mono">{d.requestId}</span>],
      ...(d.note ? [["User's note", d.note] as [string, ReactNode]] : []),
      ...(reject ? [["Reason (shown to user)", d.reason] as [string, ReactNode]] : []),
    ],
    confirmLabel: reject ? "Reject" : "Approve",
    doneLabel: reject ? "Rejected" : "Approved",
    danger: reject,
  };
}

const toolLabels = {
  dashboard_summary: "Reading the dashboard",
  dashboard_activity: "Reading daily activity",
  find_users: "Searching users",
  get_user_wallets: "Checking wallets",
  get_wallet_history: "Reading wallet history",
  list_requests: "Looking up requests",
  audit_log: "Reading the audit log",
  draft_review_request: "Preparing a review",
  draft_set_user_status: "Preparing a status change",
};

export function AdminChat({ onClose }: { onClose(): void }) {
  const queryClient = useQueryClient();
  return (
    <ChatPanel
      api={api}
      path="/chat/v1/admin/messages"
      intro="Ask about the dashboard, users, wallets, requests or the audit log. I can prepare approvals, rejections and account status changes. You confirm each one before anything changes."
      suggestions={["Summarize today's activity", "Which deposit requests are pending?", "Find users who are not activated yet"]}
      toolLabels={toolLabels}
      describe={describe}
      confirm={confirm}
      onConfirmed={() => void queryClient.invalidateQueries()}
      onClose={onClose}
    />
  );
}
