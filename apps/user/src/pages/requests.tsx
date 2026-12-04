import { CURRENCIES, errorMessage, unwrap, type WalletRequest } from "@t7/api";
import { Alert, AMOUNT_PATTERN, Button, Card, Empty, Field, formatAmount, formatTime, formFields, Input, Loadable, LoadMore, PageTitle, Select, StatusBadge, Table, Td } from "@t7/ui";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { client } from "../api";
import { walletsQuery } from "../queries";

type Kind = "deposit" | "withdraw";

export function RequestsPage() {
  return (
    <>
      <PageTitle>Deposits & withdrawals</PageTitle>
      <p className="text-sm text-neutral-400">
        An admin reviews each request. A withdrawal holds its amount until it is approved, rejected or cancelled.
      </p>
      <NewRequest />
      <RequestList kind="deposit" />
      <RequestList kind="withdraw" />
    </>
  );
}

function NewRequest() {
  const wallets = useQuery(walletsQuery);
  const queryClient = useQueryClient();
  const form = useRef<HTMLFormElement>(null);
  const [created, setCreated] = useState<WalletRequest | null>(null);

  const create = useMutation({
    mutationFn: async ({ kind, walletId, ...body }: { kind: Kind; walletId: string; currency: string; amount: string; note: string }) => {
      const path = kind === "deposit" ? "/api/v1/wallets/{walletId}/deposit-requests" : "/api/v1/wallets/{walletId}/withdraw-requests";
      return (await unwrap(client.POST(path, { params: { path: { walletId } }, body }))).data ?? null;
    },
    onSuccess: (req, { kind }) => {
      setCreated(req);
      form.current?.reset();
      void queryClient.invalidateQueries({ queryKey: ["requests", kind] });
      void queryClient.invalidateQueries({ queryKey: ["wallets"] });
    },
  });

  return (
    <Card title="New request" className="max-w-xl">
      <form
        ref={form}
        className="space-y-4"
        onSubmit={(e) => {
          const f = formFields(e);
          setCreated(null);
          create.mutate({
            kind: f.kind as Kind,
            walletId: f.walletId ?? "",
            currency: f.currency ?? "",
            amount: f.amount ?? "",
            note: f.note ?? "",
          });
        }}
      >
        {create.error && <Alert>{errorMessage(create.error)}</Alert>}
        {created && (
          <Alert tone="success">
            {created.kind === "deposit" ? "Deposit" : "Withdrawal"} request for {formatAmount(created.amount, created.currency)} sent for review.
          </Alert>
        )}
        <div className="grid grid-cols-2 gap-4">
          <Field label="Type">
            <Select name="kind">
              <option value="deposit">Deposit</option>
              <option value="withdraw">Withdrawal</option>
            </Select>
          </Field>
          <Field label="Wallet">
            <Select name="walletId" required>
              {wallets.data?.map((w) => <option key={w.id} value={w.id}>{w.id?.slice(0, 8)}…</option>)}
            </Select>
          </Field>
          <Field label="Currency">
            <Select name="currency" required>
              {CURRENCIES.map((c) => <option key={c} value={c}>{c.toUpperCase()}</option>)}
            </Select>
          </Field>
          <Field label="Amount">
            <Input name="amount" inputMode="decimal" pattern={AMOUNT_PATTERN} required placeholder="0.00" />
          </Field>
        </div>
        <Field label="Note" hint="For a deposit, give the bank transfer reference so the admin can match it.">
          <Input name="note" maxLength={255} />
        </Field>
        <Button type="submit" disabled={create.isPending}>{create.isPending ? "Sending…" : "Send request"}</Button>
      </form>
    </Card>
  );
}

function RequestList({ kind }: { kind: Kind }) {
  const queryClient = useQueryClient();
  const list = useInfiniteQuery({
    queryKey: ["requests", kind],
    queryFn: ({ pageParam }) => {
      const query = { cursor: pageParam || undefined, limit: 20 };
      return unwrap(kind === "deposit"
        ? client.GET("/api/v1/me/deposit-requests", { params: { query } })
        : client.GET("/api/v1/me/withdraw-requests", { params: { query } }));
    },
    initialPageParam: "",
    getNextPageParam: (last) => last.nextCursor || undefined,
  });
  const cancel = useMutation({
    mutationFn: (requestId: string) =>
      unwrap(kind === "deposit"
        ? client.POST("/api/v1/me/deposit-requests/{requestId}/cancel", { params: { path: { requestId } } })
        : client.POST("/api/v1/me/withdraw-requests/{requestId}/cancel", { params: { path: { requestId } } })),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["requests", kind] });
      void queryClient.invalidateQueries({ queryKey: ["wallets"] });
    },
  });
  const rows = list.data?.pages.flatMap((p) => p.data ?? []) ?? [];

  return (
    <Card title={kind === "deposit" ? "Deposit requests" : "Withdrawal requests"}>
      {cancel.error && <div className="mb-4"><Alert>{errorMessage(cancel.error)}</Alert></div>}
      <Loadable loading={list.isPending} error={list.error && errorMessage(list.error)}>
        {rows.length === 0 ? (
          <Empty>No requests yet.</Empty>
        ) : (
          <Table head={["Created", "Amount", "Status", "Note", "Review note", ""]}>
            {rows.map((r) => (
              <tr key={r.id}>
                <Td className="text-neutral-400">{formatTime(r.createdAt)}</Td>
                <Td className="tabular-nums">{formatAmount(r.amount, r.currency)}</Td>
                <Td><StatusBadge status={r.status} /></Td>
                <Td className="max-w-48 truncate text-neutral-400">{r.note}</Td>
                <Td className="max-w-48 truncate text-neutral-400">{r.reviewNote}</Td>
                <Td className="text-right">
                  {r.status === "pending" && (
                    <Button variant="secondary" size="sm" disabled={cancel.isPending} onClick={() => cancel.mutate(r.id ?? "")}>
                      Cancel
                    </Button>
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
