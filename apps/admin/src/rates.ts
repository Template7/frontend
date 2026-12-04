import { CURRENCIES } from "@t7/api";

/**
 * Approximate USD value of one unit of each currency, used only where the dashboard
 * adds currencies together (shares, totals). Fixed reference rates, not live:
 * update them here when they drift.
 */
export const USD_RATE: Record<(typeof CURRENCIES)[number], number> = {
  usd: 1,
  ntd: 0.031,
  jpy: 0.0066,
  cny: 0.14,
};

export function toUsd(amount: number, currency: string): number {
  return amount * (USD_RATE[currency as keyof typeof USD_RATE] ?? 0);
}

/** Converts between currencies through USD at the reference rates. */
export function convert(amount: number, from: string, to: string): number {
  return from === to ? amount : toUsd(amount, from) / (USD_RATE[to as keyof typeof USD_RATE] ?? 1);
}

/**
 * One fixed colour per currency, in CURRENCIES order (categorical slots 1-4, validated
 * for colour-vision deficiency against the dark card surface). A currency keeps its
 * colour on every chart.
 */
export const CURRENCY_COLOR: Record<string, string> = {
  usd: "#338ced",
  ntd: "#e76624",
  jpy: "#00a888",
  cny: "#d28e05",
};
