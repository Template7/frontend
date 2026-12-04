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
  const [fromId, setFromId] = useState(from);
  const [currency, setCurrency] = useState<string>(CURRENCIES[0]);
  const source = wallets.data?.find((w) => w.id === fromId) ?? wallets.data?.[0];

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
          <div className="space-y-2">
            <Field label="From wallet">
              <Select name="fromWalletId" value={source?.id ?? ""} onChange={(e) => setFromId(e.target.value)} required className="font-mono">
                {wallets.data?.map((w) => <option key={w.id} value={w.id}>{w.id}</option>)}
              </Select>
            </Field>
            {source && <Balances balances={source.balances ?? []} selected={currency} onPick={setCurrency} />}
          </div>
          <Field label="To wallet ID" hint="Ask the receiver for the wallet ID shown on their Wallets page.">
            <Input name="toWalletId" required maxLength={36} className="font-mono" />
          </Field>
          <div className="grid grid-cols-3 gap-4">
            <Field label="Currency">
              <Select name="currency" value={currency} onChange={(e) => setCurrency(e.target.value)} required>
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

/** The chosen wallet's balance in each currency; picking one sets the transfer's currency. */
function Balances({ balances, selected, onPick }: {
  balances: { currency?: string; amount?: string }[];
  selected: string;
  onPick(currency: string): void;
}) {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {CURRENCIES.map((c) => {
        const amount = balances.find((b) => b.currency === c)?.amount ?? "0";
        const on = c === selected;
        return (
          <button
            key={c}
            type="button"
            onClick={() => onPick(c)}
            aria-pressed={on}
            className={`rounded-md px-3 py-2 text-left ring-1 transition-colors ${on ? "bg-neutral-800 ring-neutral-500" : "ring-neutral-800 hover:bg-neutral-800/60"}`}
          >
            <div className="text-xs text-neutral-400">{c.toUpperCase()}</div>
            <div className="tabular-nums text-sm">{formatAmount(amount)}</div>
          </button>
        );
      })}
    </div>
  );
}
