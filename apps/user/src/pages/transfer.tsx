import { CURRENCIES, errorMessage, idempotencyKey, unwrap } from "@t7/api";
import { Alert, AMOUNT_PATTERN, Button, Card, Field, formatAmount, formFields, Input, PageTitle, Select } from "@t7/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSearch } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { client } from "../api";
import { walletsQuery } from "../queries";

type Transfer = { fromWalletId: string; toWalletId: string; currency: string; amount: string; note: string };

export function TransferPage() {
  const { from } = useSearch({ from: "/transfer" });
  const wallets = useQuery(walletsQuery);
  const queryClient = useQueryClient();
  // one key per transfer the user means to make: a retried submit is carried out only once
  const [key, setKey] = useState(idempotencyKey);
  const [done, setDone] = useState<Transfer | null>(null);
  const form = useRef<HTMLFormElement>(null);

  const transfer = useMutation({
    mutationFn: (t: Transfer) =>
      unwrap(client.POST("/api/v1/transfer", { body: t, params: { header: { "Idempotency-Key": key } } })),
    onSuccess: (_, t) => {
      setDone(t);
      form.current?.reset();
      setKey(idempotencyKey());
      void queryClient.invalidateQueries({ queryKey: ["wallets"] });
      void queryClient.invalidateQueries({ queryKey: ["history", t.fromWalletId] });
    },
  });

  return (
    <>
      <PageTitle>Transfer</PageTitle>
      <Card className="max-w-xl">
        <form
          ref={form}
          className="space-y-4"
          onSubmit={(e) => {
            const f = formFields(e);
            setDone(null);
            transfer.mutate({
              fromWalletId: f.fromWalletId ?? "",
              toWalletId: f.toWalletId ?? "",
              currency: f.currency ?? "",
              amount: f.amount ?? "",
              note: f.note ?? "",
            });
          }}
          // editing the form after a failure means a different transfer
          onChange={() => {
            if (transfer.isError) {
              transfer.reset();
              setKey(idempotencyKey());
            }
          }}
        >
          {transfer.error && <Alert>{errorMessage(transfer.error)}</Alert>}
          {done && (
            <Alert tone="success">
              Sent {formatAmount(done.amount, done.currency)} to {done.toWalletId}.
            </Alert>
          )}
          <Field label="From wallet">
            <Select name="fromWalletId" defaultValue={from} required>
              {wallets.data?.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.id} — {w.balances?.map((b) => formatAmount(b.amount, b.currency)).join(", ") || "empty"}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="To wallet ID" hint="Ask the receiver for the wallet ID shown on their Wallets page.">
            <Input name="toWalletId" required maxLength={36} className="font-mono" />
          </Field>
          <div className="grid grid-cols-3 gap-4">
            <Field label="Currency">
              <Select name="currency" required>
                {CURRENCIES.map((c) => <option key={c} value={c}>{c.toUpperCase()}</option>)}
              </Select>
            </Field>
            <div className="col-span-2">
              <Field label="Amount">
                <Input name="amount" inputMode="decimal" pattern={AMOUNT_PATTERN} required placeholder="0.00" />
              </Field>
            </div>
          </div>
          <Field label="Note (optional)">
            <Input name="note" maxLength={255} />
          </Field>
          <Button type="submit" disabled={transfer.isPending}>
            {transfer.isPending ? "Sending…" : "Send"}
          </Button>
        </form>
      </Card>
    </>
  );
}
