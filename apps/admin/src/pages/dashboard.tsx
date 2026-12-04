import { errorMessage, unwrap, type components } from "@t7/api";
import { Card, Empty, formatAmount, Loadable, PageTitle, Stat, Table, Td } from "@t7/ui";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { client } from "../api";

type Total = components["schemas"]["types.HttpCurrencyTotal"];

const totals = (list: Total[] | undefined) =>
  list?.length ? list.map((t) => formatAmount(t.amount, t.currency)).join(" · ") : "none";
const count = (list: Total[] | undefined) => list?.reduce((n, t) => n + (t.count ?? 0), 0) ?? 0;

export function DashboardPage() {
  const summary = useQuery({
    queryKey: ["dashboard", "summary"],
    queryFn: async () => (await unwrap(client.GET("/admin/v1/dashboard/summary"))).data,
    refetchInterval: 30_000,
  });
  const activity = useQuery({
    queryKey: ["dashboard", "activity"],
    queryFn: async () => (await unwrap(client.GET("/admin/v1/dashboard/activity", { params: { query: { days: 14 } } }))).data ?? [],
  });
  const s = summary.data;

  return (
    <>
      <PageTitle>Dashboard</PageTitle>
      <Loadable loading={summary.isPending} error={summary.error && errorMessage(summary.error)}>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label="Users" value={s?.users?.total ?? 0} sub={`${s?.users?.activated ?? 0} active · ${s?.users?.initialized ?? 0} not activated · ${s?.users?.blocked ?? 0} blocked`} />
          <Stat label="New users today" value={s?.today?.newUsers ?? 0} />
          <Link to="/requests"><Stat label="Pending deposits" value={count(s?.pendingDeposits)} sub={totals(s?.pendingDeposits)} /></Link>
          <Link to="/requests"><Stat label="Pending withdrawals" value={count(s?.pendingWithdraws)} sub={totals(s?.pendingWithdraws)} /></Link>
        </div>
        <Card title="Money held in wallets">
          {!s?.balances?.length ? <Empty>No balances yet.</Empty> : (
            <Table head={["Currency", "Total"]}>
              {s.balances.map((b) => (
                <tr key={b.currency}>
                  <Td className="font-medium uppercase">{b.currency}</Td>
                  <Td className="tabular-nums">{formatAmount(b.amount)}</Td>
                </tr>
              ))}
            </Table>
          )}
        </Card>
      </Loadable>
      <Card title="Last 14 days">
        <Loadable loading={activity.isPending} error={activity.error && errorMessage(activity.error)}>
          <Table head={["Date", "New users", "Deposits", "Transfers", "Withdrawals"]}>
            {[...(activity.data ?? [])].reverse().map((d) => (
              <tr key={d.date}>
                <Td className="text-slate-500">{d.date}</Td>
                <Td className="tabular-nums">{d.newUsers ?? 0}</Td>
                <Td className="tabular-nums">{totals(d.deposits)}</Td>
                <Td className="tabular-nums">{totals(d.transfers)}</Td>
                <Td className="tabular-nums">{totals(d.withdraws)}</Td>
              </tr>
            ))}
          </Table>
        </Loadable>
      </Card>
    </>
  );
}
