import type { components } from "./schema";

export type LoginData = components["schemas"]["types.HttpLoginRespData"];

/** Refresh the access token this long before it expires. */
const EXPIRY_MARGIN_MS = 30_000;

export interface TokenStore {
  /** The access token, or null when it is missing or about to expire. */
  accessToken(now?: number): string | null;
  refreshToken(): string | null;
  set(data: LoginData, now?: number): void;
  clear(): void;
  /** Calls fn whenever the user signs in or out; returns the unsubscribe function. */
  subscribe(fn: () => void): () => void;
}

/**
 * Keeps the access token in memory only, and the refresh token in sessionStorage so a
 * reload of the same tab stays signed in. Each app uses its own key.
 *
 * TODO: move the refresh token to an httpOnly cookie once the backend can set one,
 * so injected script can't read it.
 */
export function createTokenStore(
  key: string,
  storage: Pick<Storage, "getItem" | "setItem" | "removeItem"> | undefined = globalThis.sessionStorage,
): TokenStore {
  let access: { token: string; expiresAt: number } | null = null;
  const listeners = new Set<() => void>();
  const notify = () => listeners.forEach((fn) => fn());

  return {
    accessToken(now = Date.now()) {
      return access && access.expiresAt - EXPIRY_MARGIN_MS > now ? access.token : null;
    },
    refreshToken() {
      return storage?.getItem(key) ?? null;
    },
    set(data, now = Date.now()) {
      if (!data.accessToken || !data.refreshToken) throw new Error("login response without tokens");
      access = { token: data.accessToken, expiresAt: now + (data.expiresIn ?? 0) * 1000 };
      storage?.setItem(key, data.refreshToken);
      notify();
    },
    clear() {
      const had = access !== null || storage?.getItem(key) != null;
      access = null;
      storage?.removeItem(key);
      if (had) notify();
    },
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}
