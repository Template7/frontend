import type { FormEvent } from "react";

/** Reads a submitted form's fields as strings. */
export function formFields(e: FormEvent<HTMLFormElement>): Record<string, string> {
  e.preventDefault();
  return Object.fromEntries([...new FormData(e.currentTarget)].map(([k, v]) => [k, String(v).trim()]));
}

/** A positive decimal with at most two fraction digits; the backend checks each currency's own precision. */
export const AMOUNT_PATTERN = "\\d+(\\.\\d{1,2})?";
