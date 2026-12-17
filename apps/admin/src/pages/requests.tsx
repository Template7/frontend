import { errorMessage, unwrap } from "@t7/api";
import { Alert, Button, Card, Empty, formatAmount, formatTime, Loadable, LoadMore, PageTitle, Select, shortId, StatusBadge, Table, Td } from "@t7/ui";
import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { client } from "../api";

type Kind = "deposit" | "withdraw";
type Status = "pending" | "approved" | "rejected" | "cancelled";

export function RequestsPage() {
  const [status, setStatus] = useState<Status>("pending");
  return (
    <>
      <PageTitle
        actions={
          <Select dense value={status} onChange={(e) => setStatus(e.target.value as Status)} className="w-40">
            <option value="pending">Pending</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
            <option value="cancelled">Cancelled</option>
          </Select>
        }
      >
        Deposit & withdrawal requests
      </PageTitle>
      <RequestList kind="deposit" status={status} />
      <RequestList kind="withdraw" status={status} />
    </>
  );
}

function RequestList({ kind, status }: { kind: Kind; status: Status }) {
  const queryClient = useQueryClient();
  const list = useInfiniteQuery({
    queryKey: ["requests", kind, status],
    queryFn: ({ pageParam }) => {
      const query = { status, cursor: pageParam || undefined, limit: 50 };
      return unwrap(kind === "deposit"
        ? client.GET("/admin/v1/deposit-requests", { params: { query } })
        : client.GET("/admin/v1/withdraw-requests", { params: { query } }));
    },
    initialPageParam: "",
    getNextPageParam: (last) => last.nextCursor || undefined,
  });

  const review = useMutation({
    mutationFn: ({ requestId, approve, reason }: { requestId: string; approve: boolean; reason?: string }) => {
      const path = { params: { path: { requestId } } };
      if (kind === "deposit") {
        return unwrap(approve
          ? client.POST("/admin/v1/deposit-requests/{requestId}/approve", path)
          : client.POST("/admin/v1/deposit-requests/{requestId}/reject", { ...path, body: { reason } }));
      }
      return unwrap(approve
        ? client.POST("/admin/v1/withdraw-requests/{requestId}/approve", path)
        : client.POST("/admin/v1/withdraw-requests/{requestId}/reject", { ...path, body: { reason } }));
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ["requests", kind] });
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      // an approval moves money: wallets and their history change
      void queryClient.invalidateQueries({ queryKey: ["user"] });
      void queryClient.invalidateQueries({ queryKey: ["walletHistory"] });
    },
  });

  function approve(id: string, label: string) {
    if (confirm(`Approve this ${label}? The money moves at once.`)) review.mutate({ requestId: id, approve: true });
  }
  function reject(id: string) {
    const reason = prompt("Reason for rejecting (shown to the user):");
    if (reason !== null) review.mutate({ requestId: id, approve: false, reason: reason.trim() });
  }

  const rows = list.data?.pages.flatMap((p) => p.data ?? []) ?? [];
  const label = kind === "deposit" ? "deposit" : "withdrawal";

  return (
    <Card title={kind === "deposit" ? "Deposits" : "Withdrawals"}>
      {review.error && <div className="mb-4"><Alert>{errorMessage(review.error)}</Alert></div>}
      <Loadable loading={list.isPending} error={list.error && errorMessage(list.error)}>
        {rows.length === 0 ? <Empty>No {status} {label}s.</Empty> : (
          <Table head={["Created", "User", "Wallet", "Amount", "Note", "Status", ""]}>
            {rows.map((r) => (
              <tr key={r.id}>
                <Td className="text-neutral-400">{formatTime(r.createdAt)}</Td>
                <Td className="font-mono text-xs" >{shortId(r.userId)}</Td>
                <Td className="font-mono text-xs">{shortId(r.walletId)}</Td>
                <Td className="tabular-nums font-medium">{formatAmount(r.amount, r.currency)}</Td>
                <Td className="max-w-56 truncate text-neutral-400">{r.note}</Td>
                <Td>
                  <StatusBadge status={r.status} />
                  {r.reviewNote && <div className="mt-0.5 max-w-40 truncate text-xs text-neutral-400">{r.reviewNote}</div>}
                </Td>
                <Td className="space-x-2 text-right">
                  {r.status === "pending" && (
                    <>
                      <Button size="sm" disabled={review.isPending} onClick={() => approve(r.id ?? "", label)}>Approve</Button>
                      <Button size="sm" variant="secondary" disabled={review.isPending} onClick={() => reject(r.id ?? "")}>Reject</Button>
                    </>
                  )}
                </Td>
              </tr>
            ))}
          </Table>
        )}
        <LoadMore hasMore={list.hasNextPage} loading={list.isFetchingNextPage} onClick={() => void list.fetchNextPage()} />
      </Loadable>
    </Card>
  );
}
