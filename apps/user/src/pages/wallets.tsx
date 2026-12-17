import { errorMessage } from "@t7/api";
import { Button, Card, Empty, formatAmount, Loadable, PageTitle, Table, Td } from "@t7/ui";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { walletsQuery } from "../queries";

export function WalletsPage() {
  const wallets = useQuery(walletsQuery);
  return (
    <>
      <PageTitle>Wallets</PageTitle>
      <Loadable loading={wallets.isPending} error={wallets.error && errorMessage(wallets.error)}>
        {wallets.data?.length === 0 && <Empty>You have no wallet yet.</Empty>}
        {/* columns follow the space left by the assistant panel, not the viewport */}
        <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,24rem),1fr))] gap-6">
          {wallets.data?.map((w) => (
            <Card
              key={w.id}
              title={<WalletId id={w.id ?? ""} />}
              actions={
                <>
                  <Link to="/wallets/$walletId" params={{ walletId: w.id ?? "" }}>
                    <Button variant="secondary" size="sm">History</Button>
                  </Link>
                  <Link to="/transfer" search={{ from: w.id }}>
                    <Button size="sm">Transfer</Button>
                  </Link>
                </>
              }
            >
              {!w.balances?.length ? (
                <Empty>No balance yet.</Empty>
              ) : (
                <Table head={["Currency", "Balance"]}>
                  {w.balances.map((b) => (
                    <tr key={b.currency}>
                      <Td className="font-medium uppercase">{b.currency}</Td>
                      <Td className="tabular-nums">{formatAmount(b.amount)}</Td>
                    </tr>
                  ))}
                </Table>
              )}
            </Card>
          ))}
        </div>
      </Loadable>
    </>
  );
}

/** The wallet id, with a button to copy it: others need it to send you money. */
export function WalletId({ id }: { id: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <span className="flex min-w-0 items-center gap-2">
      <span className="truncate font-mono text-xs text-neutral-400" title={id}>{id}</span>
      <Button
        variant="ghost"
        size="sm"
        onClick={() => void navigator.clipboard.writeText(id).then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        })}
      >
        {copied ? "Copied" : "Copy"}
      </Button>
    </span>
  );
}
