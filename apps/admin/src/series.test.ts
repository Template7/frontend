import { describe, expect, it } from "vitest";
import { balanceSeries, currencyShares, flowSeries } from "./series";

const t = (currency: string, amount: string) => ({ currency, amount, count: 1 });

const days = [
  { date: "2026-12-01", deposits: [t("usd", "100")], withdraws: [], transfers: [] },
  { date: "2026-12-02", deposits: [t("usd", "50"), t("jpy", "1000")], withdraws: [t("usd", "30")], transfers: [t("usd", "20")] },
  { date: "2026-12-03", deposits: [], withdraws: [t("usd", "20")], transfers: [] },
];

describe("balanceSeries", () => {
  it("works the balances back from today", () => {
    const s = balanceSeries(days, [t("usd", "100"), t("jpy", "1000")], ["usd", "jpy"]);
    expect(s.map((p) => p.date)).toEqual(["2026-12-01", "2026-12-02", "2026-12-03"]);
    // today 100; before today's 20 withdrawal 120; before 12-02's +50 -30, 100; jpy arrived on 12-02
    expect(s.map((p) => p.balances.usd)).toEqual([100, 120, 100]);
    expect(s.map((p) => p.balances.jpy)).toEqual([0, 1000, 1000]);
    expect(s[2]!.totalUsd).toBe(106.6); // 100 + 1000 × 0.0066
  });

  it("ignores transfers and handles no data", () => {
    expect(balanceSeries([], [t("usd", "5")], ["usd"])).toEqual([]);
    expect(balanceSeries(days.slice(0, 1), undefined, ["usd"])[0]!.balances.usd).toBe(0);
  });
});

describe("flowSeries", () => {
  it("adds deposits and withdrawals per day in USD", () => {
    expect(flowSeries(days)[1]).toEqual({ date: "2026-12-02", deposits: 56.6, withdraws: 30 });
  });
});

describe("currencyShares", () => {
  it("gives each currency's share of the USD total, leaving out empty ones", () => {
    const s = currencyShares([t("usd", "75"), t("ntd", "0"), t("cny", "178.5714")], ["usd", "ntd", "jpy", "cny"]);
    expect(s.map((x) => x.currency)).toEqual(["usd", "cny"]);
    expect(s[0]!.share).toBeCloseTo(0.75, 3);
    expect(s[1]!.share).toBeCloseTo(0.25, 3);
  });
});
