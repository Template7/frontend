import { CURRENCIES, errorMessage, unwrap, type components } from "@t7/api";
import { Button, Card, Empty, formatAmount, Loadable, PageTitle, Select, Stat, Table, Td } from "@t7/ui";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { client } from "../api";
import { DayLines, formatNumber, formatUsd, SharePie } from "../charts";
import { convert, CURRENCY_COLOR, USD_RATE } from "../rates";
import { balanceSeries, currencyShares, flowSeries, type BalancePoint, type FlowPoint } from "../series";

type Total = components["schemas"]["types.HttpCurrencyTotal"];

const RANGES = [7, 30, 90] as const;
type Currency = (typeof CURRENCIES)[number];

// not currency colours: on this page blue, orange, aqua and yellow mean USD, NTD, JPY and CNY
const TOTAL_COLOR = "#d4d4d4";
const FLOW_COLOR = { deposits: "#9887ef", withdraws: "#e24d8b" }; // categorical slots 7 and 5, validated as a pair

const totals = (list: Total[] | undefined) =>
  list?.length ? list.map((t) => formatAmount(t.amount, t.currency)).join(" · ") : "none";
const count = (list: Total[] | undefined) => list?.reduce((n, t) => n + (t.count ?? 0), 0) ?? 0;

export function DashboardPage() {
  const [days, setDays] = useState<(typeof RANGES)[number]>(30);
  // the per-currency chart shows every currency in one unit, so the lines compare
  const [unit, setUnit] = useState<Currency>("usd");
  const summary = useQuery({
    queryKey: ["dashboard", "summary"],
    queryFn: async () => (await unwrap(client.GET("/admin/v1/dashboard/summary"))).data,
    refetchInterval: 30_000,
  });
  const activity = useQuery({
    queryKey: ["dashboard", "activity", days],
    queryFn: async () => (await unwrap(client.GET("/admin/v1/dashboard/activity", { params: { query: { days } } }))).data ?? [],
    placeholderData: (prev) => prev,
  });
  const s = summary.data;

  const charts = useMemo(() => {
    if (!s || !activity.data) return null;
    return {
      balances: balanceSeries(activity.data, s.balances, CURRENCIES),
      flows: flowSeries(activity.data),
      shares: currencyShares(s.balances, CURRENCIES),
    };
  }, [s, activity.data]);

  return (
    <>
      <PageTitle
        actions={
          <div className="flex rounded-md ring-1 ring-neutral-700" role="group" aria-label="Date range">
            {RANGES.map((r) => (
              <Button key={r} size="sm" variant={r === days ? "secondary" : "ghost"} className="rounded-none ring-0 first:rounded-l-md last:rounded-r-md" aria-pressed={r === days} onClick={() => setDays(r)}>
                {r} days
              </Button>
            ))}
          </div>
        }
      >
        Dashboard
      </PageTitle>

      <Loadable loading={summary.isPending} error={summary.error && errorMessage(summary.error)}>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label="Users" value={s?.users?.total ?? 0} sub={`${s?.users?.activated ?? 0} active · ${s?.users?.initialized ?? 0} not activated · ${s?.users?.blocked ?? 0} blocked`} />
          <Stat label="New users today" value={s?.today?.newUsers ?? 0} />
          <Link to="/requests"><Stat label="Pending deposits" value={count(s?.pendingDeposits)} sub={totals(s?.pendingDeposits)} /></Link>
          <Link to="/requests"><Stat label="Pending withdrawals" value={count(s?.pendingWithdraws)} sub={totals(s?.pendingWithdraws)} /></Link>
        </div>
      </Loadable>

      <Loadable loading={activity.isPending || summary.isPending} error={activity.error && errorMessage(activity.error)}>
        {charts && (
          <>
            <div className="grid gap-6 lg:grid-cols-5">
              <Card title="Money held, by currency (share of ≈ USD value)" className="lg:col-span-2">
                {charts.shares.length === 0 ? <Empty>No money held yet.</Empty> : (
                  <SharePie
                    slices={charts.shares.map((x) => ({
                      name: x.currency.toUpperCase(),
                      value: x.usd,
                      share: x.share,
                      color: CURRENCY_COLOR[x.currency]!,
                      detail: formatAmount(String(x.amount), x.currency),
                    }))}
                  />
                )}
              </Card>
              <Card title="Total money held (≈ USD)" className="lg:col-span-3">
                <DayLines<BalancePoint>
                  data={charts.balances}
                  format={formatUsd}
                  series={[{ name: "Total", color: TOTAL_COLOR, value: (p) => p.totalUsd }]}
                />
              </Card>
            </div>

            <Card title="Deposits and withdrawals per day (≈ USD)">
              <DayLines<FlowPoint>
                data={charts.flows}
                format={formatUsd}
                series={[
                  { name: "Deposits", color: FLOW_COLOR.deposits, value: (p) => p.deposits },
                  { name: "Withdrawals", color: FLOW_COLOR.withdraws, value: (p) => p.withdraws },
                ]}
              />
            </Card>

            <Card
              title="Money held per currency"
              actions={
                <label className="flex items-center gap-2 text-sm whitespace-nowrap text-neutral-400">
                  Shown in
                  <Select dense value={unit} onChange={(e) => setUnit(e.target.value as Currency)} className="w-24">
                    {CURRENCIES.map((c) => <option key={c} value={c}>{c.toUpperCase()}</option>)}
                  </Select>
                </label>
              }
            >
              <DayLines<BalancePoint>
                data={charts.balances}
                format={(n) => `${formatNumber(n)} ${unit.toUpperCase()}`}
                series={CURRENCIES.map((c) => ({
                  name: c.toUpperCase(),
                  color: CURRENCY_COLOR[c]!,
                  value: (p: BalancePoint) => Math.round(convert(p.balances[c] ?? 0, c, unit) * 100) / 100,
                }))}
              />
            </Card>

            <p className="text-xs text-neutral-500">
              Charts that add currencies together use fixed reference rates, not live ones: 1 USD ={" "}
              {CURRENCIES.filter((c) => c !== "usd").map((c) => `${formatNumber(1 / USD_RATE[c])} ${c.toUpperCase()}`).join(" = ")}.
              Days are UTC; today is so far.
            </p>

            <Card title="Activity per day">
              <details>
                <summary className="cursor-pointer text-sm text-neutral-400">Show as a table</summary>
                <div className="mt-4">
                  <Table head={["Date", "New users", "Deposits", "Transfers", "Withdrawals"]}>
                    {[...(activity.data ?? [])].reverse().map((d) => (
                      <tr key={d.date}>
                        <Td className="text-neutral-400">{d.date}</Td>
                        <Td className="tabular-nums">{d.newUsers ?? 0}</Td>
                        <Td className="tabular-nums">{totals(d.deposits)}</Td>
                        <Td className="tabular-nums">{totals(d.transfers)}</Td>
                        <Td className="tabular-nums">{totals(d.withdraws)}</Td>
                      </tr>
                    ))}
                  </Table>
                </div>
              </details>
            </Card>
          </>
        )}
      </Loadable>
    </>
  );
}
