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

  constructor(status: number, body?: unknown) {
    const b = (typeof body === "object" && body !== null ? body : {}) as ErrorBody;
    super(b.message || (status === 0 ? "network error" : `request failed (${status})`));
    this.name = "ApiError";
    this.status = status;
    this.code = b.code;
    this.requestId = b.requestId;
  }
}

/** Returns the body of a successful call, or throws an ApiError. */
export async function unwrap<T>(
  call: Promise<{ data?: T; error?: unknown; response: Response }>,
): Promise<T> {
  const { data, error, response } = await call;
  if (error !== undefined || !response.ok) throw new ApiError(response.status, error);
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
      : e.status === 429 ? "Too many attempts. Wait a few minutes and try again."
      : e.message;
    return e.requestId ? `${text} (request ${e.requestId})` : text;
  }
  if (e instanceof TypeError) return "Can't reach the server. Check your connection and try again.";
  return e instanceof Error ? e.message : String(e);
}
