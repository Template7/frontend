import { errorMessage, unwrap, type AdminUser } from "@t7/api";
import { Badge, Button, Card, Empty, formatAmount, formatTime, Loadable, LoadMore, PageTitle, StatusBadge, Table, Td } from "@t7/ui";
import { useInfiniteQuery, useQuery, useQueryClient, type InfiniteData } from "@tanstack/react-query";
import { Link, useParams } from "@tanstack/react-router";
import { useState, type ReactNode } from "react";
import { client } from "../api";

type UsersPage = { data?: AdminUser[] };

const directions: Record<string, { label: string; tone: "green" | "red" | "blue" | "yellow"; sign: string }> = {
  deposit: { label: "Deposit", tone: "green", sign: "+" },
  transferIn: { label: "Received", tone: "blue", sign: "+" },
  withdraw: { label: "Withdrawal", tone: "red", sign: "−" },
  transferOut: { label: "Sent", tone: "yellow", sign: "−" },
};

/** One user's details, wallets and wallet history. */
export function UserPage() {
  const { userId } = useParams({ from: "/users/$userId" });
  const queryClient = useQueryClient();

  // there is no single-user route: use the loaded list, or look the user up in the first page
  const user = useQuery({
    queryKey: ["user", userId],
    queryFn: async () => {
      const cached = queryClient.getQueryData<InfiniteData<UsersPage>>(["users"]);
      const found = cached?.pages.flatMap((p) => p.data ?? []).find((u) => u.userId === userId);
      if (found) return found;
      const page = await unwrap(client.GET("/admin/v1/users", { params: { query: { limit: 200 } } }));
      return page.data?.find((u) => u.userId === userId) ?? null;
    },
  });
  const wallets = useQuery({
    queryKey: ["user", userId, "wallets"],
    queryFn: async () => (await unwrap(client.GET("/admin/v1/users/{userId}/wallets", { params: { path: { userId } } }))).data ?? [],
  });
  const [picked, setPicked] = useState<string | null>(null);
  const walletId = picked ?? wallets.data?.[0]?.id ?? null;
  const u = user.data;

  return (
    <>
      <div className="space-y-1">
        <Link to="/users" className="text-sm text-neutral-400 hover:text-neutral-100">← Users</Link>
        <PageTitle>{u?.username ?? "User"}</PageTitle>
      </div>

      <Card title="Account">
        <dl className="grid gap-x-8 gap-y-3 text-sm sm:grid-cols-3">
          <Item label="User ID"><span className="font-mono text-xs">{userId}</span></Item>
          <Item label="Nickname">{u?.nickname || "—"}</Item>
          <Item label="Email">{u?.email || "—"}</Item>
          <Item label="Role">{u?.role ?? "—"}</Item>
          <Item label="Status"><StatusBadge status={u?.status} /></Item>
          <Item label="Created">{formatTime(u?.createdAt)}</Item>
        </dl>
      </Card>

      <Loadable loading={wallets.isPending} error={wallets.error && errorMessage(wallets.error)}>
        {wallets.data?.length === 0 ? <Card title="Wallets"><Empty>This user has no wallet.</Empty></Card> : (
          <div className="grid gap-4 md:grid-cols-2">
            {wallets.data?.map((w) => (
              <button
                key={w.id}
                type="button"
                onClick={() => setPicked(w.id ?? null)}
                aria-pressed={w.id === walletId}
                className={`rounded-lg bg-neutral-900 p-4 text-left ring-1 transition-colors hover:ring-neutral-600 ${w.id === walletId ? "ring-neutral-400" : "ring-neutral-800"}`}
              >
                <div className="font-mono text-xs text-neutral-400">{w.id}</div>
                <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm tabular-nums">
                  {w.balances?.map((b) => <span key={b.currency}>{formatAmount(b.amount, b.currency)}</span>)}
                </div>
              </button>
            ))}
          </div>
        )}
      </Loadable>

      {walletId && <WalletHistory walletId={walletId} />}
    </>
  );
}

function WalletHistory({ walletId }: { walletId: string }) {
  const history = useInfiniteQuery({
    queryKey: ["walletHistory", walletId],
    queryFn: ({ pageParam }) =>
      unwrap(client.GET("/admin/v1/wallets/{walletId}/history", {
        params: { path: { walletId }, query: { cursor: pageParam || undefined, limit: 50, order: "desc" } },
      })),
    // newest first; "Load more" goes back in time
    initialPageParam: "",
    getNextPageParam: (last) => last.nextCursor || undefined,
  });
  const rows = history.data?.pages.flatMap((p) => p.data ?? []) ?? [];

  return (
    <Card title="Wallet history" actions={<Button size="sm" variant="ghost" onClick={() => void history.refetch()}>Refresh</Button>}>
      <Loadable loading={history.isPending} error={history.error && errorMessage(history.error)}>
        {rows.length === 0 ? <Empty>No activity yet.</Empty> : (
          <Table head={["Time", "Type", "Amount", "Balance after", "Note"]}>
            {rows.map((h, i) => {
              const d = directions[h.direction ?? ""];
              return (
                <tr key={i}>
                  <Td className="text-neutral-400">{formatTime(h.timestamp)}</Td>
                  <Td>{d ? <Badge tone={d.tone}>{d.label}</Badge> : h.direction}</Td>
                  <Td className="tabular-nums">{d?.sign}{formatAmount(h.amount, h.currency)}</Td>
                  <Td className="tabular-nums text-neutral-400">{formatAmount(h.balanceAfter, h.currency)}</Td>
                  <Td className="max-w-xs truncate text-neutral-400">{h.note}</Td>
                </tr>
              );
            })}
          </Table>
        )}
        <LoadMore hasMore={history.hasNextPage} loading={history.isFetchingNextPage} onClick={() => void history.fetchNextPage()} />
      </Loadable>
    </Card>
  );
}

function Item({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-neutral-400">{label}</dt>
      <dd className="mt-0.5">{children}</dd>
    </div>
  );
}
