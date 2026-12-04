const dateTime = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

/** Formats a unix-ms timestamp from the backend. */
export function formatTime(ms: number | undefined): string {
  return ms ? dateTime.format(new Date(ms)) : "—";
}

/**
 * Formats a decimal amount string. Amounts stay strings end to end, so no precision
 * is lost to floating point; this only groups the integer digits.
 */
export function formatAmount(amount: string | undefined, currency?: string): string {
  if (!amount) return "—";
  const [int = "0", frac] = amount.split(".");
  const sign = int.startsWith("-") ? "-" : "";
  const grouped = int.replace("-", "").replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${sign}${grouped}${frac ? `.${frac}` : ""}${currency ? ` ${currency.toUpperCase()}` : ""}`;
}

export function shortId(id: string | undefined): string {
  return id ? `${id.slice(0, 8)}…` : "—";
}
