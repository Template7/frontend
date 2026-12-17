import type { components } from "./schema";

export type LoginData = components["schemas"]["types.HttpLoginRespData"];

/** Refresh the access token this long before it expires. */
const EXPIRY_MARGIN_MS = 30_000;

/** Time for a change to localStorage to reach the other tabs. */
const SYNC_MS = 100;

export interface TokenStore {
  /** The access token, or null when it is missing or about to expire. */
  accessToken(now?: number): string | null;
  refreshToken(): string | null;
  set(data: LoginData, now?: number): void;
  clear(): void;
  /** Calls fn whenever the user signs in or out; returns the unsubscribe function. */
  subscribe(fn: () => void): () => void;
  /** Runs fn while no other tab (or call) with the same key is inside exclusive. */
  exclusive<T>(fn: () => Promise<T>): Promise<T>;
}

/**
 * Keeps the access token in memory only, and the refresh token in storage, each app under
 * its own key. With sessionStorage (the default) a reload of the tab stays signed in; with
 * localStorage all tabs share one session, and signing in or out in one does so in all.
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

  // fires only for changes made by other tabs; key is null when the whole storage was cleared
  globalThis.addEventListener?.("storage", (e: StorageEvent) => {
    if (e.storageArea !== storage || (e.key !== key && e.key !== null)) return;
    // a token replaced by its successor is the same session: nothing to do
    if (e.key === key && e.oldValue !== null && e.newValue !== null) return;
    access = null;
    notify();
  });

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
    exclusive(fn) {
      // missing outside secure contexts (plain http, except localhost)
      const locks = globalThis.navigator?.locks as LockManager | undefined;
      if (!locks) return fn();
      return new Promise((resolve, reject) => {
        locks
          .request(`${key}.lock`, async () => {
            await fn().then(resolve, reject);
            // other tabs see a change to storage slightly late: let it arrive before their turn
            await new Promise((r) => setTimeout(r, SYNC_MS));
          })
          .catch(reject);
      });
    },
  };
}
