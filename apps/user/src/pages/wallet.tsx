import { errorMessage, unwrap } from "@t7/api";
import { Badge, Card, Empty, formatAmount, formatTime, Loadable, LoadMore, PageTitle, Table, Td } from "@t7/ui";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useParams } from "@tanstack/react-router";
import { client } from "../api";
import { WalletId } from "./wallets";

const directions: Record<string, { label: string; tone: "green" | "red" | "blue" | "yellow"; sign: string }> = {
  deposit: { label: "Deposit", tone: "green", sign: "+" },
  transferIn: { label: "Received", tone: "blue", sign: "+" },
  withdraw: { label: "Withdrawal", tone: "red", sign: "−" },
  transferOut: { label: "Sent", tone: "yellow", sign: "−" },
};

export function WalletPage() {
  const { walletId } = useParams({ from: "/wallets/$walletId" });
  const history = useInfiniteQuery({
    queryKey: ["history", walletId],
    queryFn: ({ pageParam }) =>
      unwrap(client.GET("/api/v1/wallets/{walletId}/history", {
        params: { path: { walletId }, query: { cursor: pageParam || undefined, limit: 50, order: "desc" } },
      })),
    // newest first; "Load more" goes back in time
    initialPageParam: "",
    getNextPageParam: (last) => last.nextCursor || undefined,
  });
  const rows = history.data?.pages.flatMap((p) => p.data ?? []) ?? [];

  return (
    <>
      <PageTitle>Wallet history</PageTitle>
      <Card title={<WalletId id={walletId} />}>
        <Loadable loading={history.isPending} error={history.error && errorMessage(history.error)}>
          {rows.length === 0 ? (
            <Empty>No activity yet.</Empty>
          ) : (
            <Table head={["Time", "Type", "Amount", "Balance after", "Note"]}>
              {rows.map((h, i) => {
                const d = directions[h.direction ?? ""];
                return (
                  <tr key={i}>
                    <Td className="text-neutral-400">{formatTime(h.timestamp)}</Td>
                    <Td>{d ? <Badge tone={d.tone}>{d.label}</Badge> : h.direction}</Td>
                    <Td className="tabular-nums">{d?.sign}{formatAmount(h.amount, h.currency)}</Td>
                    <Td className="tabular-nums text-neutral-400">{formatAmount(h.balanceAfter)}</Td>
                    <Td className="max-w-xs truncate text-neutral-400">{h.note}</Td>
                  </tr>
                );
              })}
            </Table>
          )}
          <LoadMore hasMore={history.hasNextPage} loading={history.isFetchingNextPage} onClick={() => void history.fetchNextPage()} />
        </Loadable>
      </Card>
    </>
  );
}
