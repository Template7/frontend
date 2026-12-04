import type { components } from "@t7/api";
import { toUsd } from "./rates";

type Total = components["schemas"]["types.HttpCurrencyTotal"];
type Day = components["schemas"]["types.HttpDashboardDay"];

const round = (n: number) => Math.round(n * 100) / 100;

function amountOf(list: Total[] | undefined, currency: string): number {
  return (list ?? []).reduce((n, t) => (t.currency === currency ? n + Number(t.amount ?? 0) : n), 0);
}

function usdOf(list: Total[] | undefined): number {
  return (list ?? []).reduce((n, t) => n + toUsd(Number(t.amount ?? 0), t.currency ?? ""), 0);
}

export interface BalancePoint {
  date: string;
  /** End-of-day balance per currency, in its own units. */
  balances: Record<string, number>;
  /** All currencies together, in USD at the reference rates. */
  totalUsd: number;
}

/**
 * End-of-day money held per day, worked back from the current balances: only
 * deposits and withdrawals change the total (a transfer moves money between
 * wallets), and a withdrawal leaves the balance when it is approved, together
 * with its history row. The last day is today so far.
 */
export function balanceSeries(days: Day[], current: Total[] | undefined, currencies: readonly string[]): BalancePoint[] {
  const bal = new Map(currencies.map((c) => [c, amountOf(current, c)]));
  const out: BalancePoint[] = [];
  for (let i = days.length - 1; i >= 0; i--) {
    const day = days[i]!;
    const balances = Object.fromEntries(currencies.map((c) => [c, round(bal.get(c)!)]));
    const totalUsd = round(currencies.reduce((n, c) => n + toUsd(bal.get(c)!, c), 0));
    out.unshift({ date: day.date ?? "", balances, totalUsd });
    // step back to the end of the previous day
    for (const c of currencies) {
      bal.set(c, bal.get(c)! - amountOf(day.deposits, c) + amountOf(day.withdraws, c));
    }
  }
  return out;
}

export interface FlowPoint {
  date: string;
  /** In USD at the reference rates. */
  deposits: number;
  withdraws: number;
}

export function flowSeries(days: Day[]): FlowPoint[] {
  return days.map((d) => ({ date: d.date ?? "", deposits: round(usdOf(d.deposits)), withdraws: round(usdOf(d.withdraws)) }));
}

export interface Share {
  currency: string;
  amount: number;
  usd: number;
  /** 0-1 of the USD total. */
  share: number;
}

export function currencyShares(current: Total[] | undefined, currencies: readonly string[]): Share[] {
  const rows = currencies.map((c) => {
    const amount = amountOf(current, c);
    return { currency: c, amount, usd: toUsd(amount, c), share: 0 };
  });
  const total = rows.reduce((n, r) => n + r.usd, 0);
  return rows.filter((r) => r.usd > 0).map((r) => ({ ...r, share: r.usd / total }));
}
