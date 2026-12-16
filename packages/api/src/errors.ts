/** The backend's error body: `{ code, message, requestId }`. */
interface ErrorBody {
  code?: number;
  message?: string;
  requestId?: string;
}

/** A non-2xx answer from the backend, or a network failure (status 0). */
export class ApiError extends Error {
  readonly status: number;
  /** The backend's own error code, e.g. 1045 for a blocked account. */
  readonly code: number | undefined;
  /** Quote this when reporting a problem: it finds the request in the logs. */
  readonly requestId: string | undefined;
  /** Seconds to wait before trying again, from a 429's Retry-After header. */
  readonly retryAfter: number | undefined;

  constructor(status: number, body?: unknown, headers?: Headers) {
    const b = (typeof body === "object" && body !== null ? body : {}) as ErrorBody;
    super(b.message || (status === 0 ? "network error" : `request failed (${status})`));
    this.name = "ApiError";
    this.status = status;
    this.code = b.code;
    this.requestId = b.requestId;
    const wait = Number(headers?.get("Retry-After"));
    this.retryAfter = Number.isFinite(wait) && wait > 0 ? Math.ceil(wait) : undefined;
  }
}

/** Returns the body of a successful call, or throws an ApiError. */
export async function unwrap<T>(
  call: Promise<{ data?: T; error?: unknown; response: Response }>,
): Promise<T> {
  const { data, error, response } = await call;
  if (error !== undefined || !response.ok) throw new ApiError(response.status, error, response.headers);
  return data as T;
}

/** A fresh Idempotency-Key, so a retried money request is carried out only once. */
export function idempotencyKey(): string {
  return crypto.randomUUID();
}

/** A message to show the user; includes the request id, which finds the request in the logs. */
export function errorMessage(e: unknown): string {
  if (e instanceof ApiError) {
    const text =
      e.status === 0 ? "Can't reach the server. Check your connection and try again."
      : e.status === 429 ? tooMany(e.retryAfter)
      : e.message;
    return e.requestId ? `${text} (request ${e.requestId})` : text;
  }
  if (e instanceof TypeError) return "Can't reach the server. Check your connection and try again.";
  return e instanceof Error ? e.message : String(e);
}

function tooMany(seconds: number | undefined): string {
  if (seconds === undefined) return "Too many attempts. Wait a few minutes and try again.";
  if (seconds < 90) return `Too many requests. Try again in ${seconds} seconds.`;
  return `Too many attempts. Try again in ${Math.ceil(seconds / 60)} minutes.`;
}
