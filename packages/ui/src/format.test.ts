import { describe, expect, it } from "vitest";
import { formatAmount } from "./format";

describe("formatAmount", () => {
  it.each([
    ["0", undefined, "0"],
    ["1234567.891", "usd", "1,234,567.891 USD"],
    ["-1000.5", undefined, "-1,000.5"],
    ["999", "ntd", "999 NTD"],
    [undefined, "usd", "—"],
  ])("%s %s → %s", (amount, currency, want) => {
    expect(formatAmount(amount, currency)).toBe(want);
  });
});
