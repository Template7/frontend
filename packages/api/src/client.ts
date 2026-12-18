import createClient, { type Middleware } from "openapi-fetch";
import { ApiError, unwrap } from "./errors";
import type { paths } from "./schema";
import type { TokenStore } from "./tokens";

export interface ApiOptions {
  store: TokenStore;
  /** Defaults to "" (same origin); the dev server and nginx proxy /api and /admin to the backend. */
  baseUrl?: string;
  fetch?: typeof globalThis.fetch;
}

export type Client = ReturnType<typeof createClient<paths>>;

export interface Api {
  /** Calls authenticated routes; refreshes the access token when needed. */
  client: Client;
  store: TokenStore;
  /** Signs a user in. The backend refuses the admin here: see loginWithGoogle. */
  login(username: string, password: string): Promise<void>;
  /** The OAuth client id to ask Google for an ID token with; "" when not configured. */
  googleClientId(): Promise<string>;
  /** Signs the admin in with a Google ID token; the backend checks which account it is. */
  loginWithGoogle(idToken: string): Promise<void>;
  /** Gets a new access token from the stored refresh token; false when signed out. */
  restore(): Promise<boolean>;
  /** A valid access token (refreshed when needed), or null when signed out. For calls outside client. */
  token(): Promise<string | null>;
  logout(): Promise<void>;
}

export function createApi({ store, baseUrl = "", fetch }: ApiOptions): Api {
  const opts = { baseUrl, ...(fetch ? { fetch } : {}) };
  // login and refresh go through a client without the auth middleware
  const bare = createClient<paths>(opts);
  const client = createClient<paths>(opts);

  // one refresh at a time, across tabs too: each refresh token works only once, and a second
  // use ends the session. The token is read inside the lock, so it is the latest one.
  let refreshing: Promise<string | null> | null = null;

  function refresh(): Promise<string | null> {
    refreshing ??= store.exclusive(async () => {
      const refreshToken = store.refreshToken();
      if (!refreshToken) return null;
      const { data, error, response } = await bare.POST("/api/v1/login/refresh", {
        body: { refreshToken },
      });
      if (response.status === 401) {
        store.clear();
        return null;
      }
      if (error !== undefined || !data?.data) throw new ApiError(response.status, error, response.headers);
      store.set(data.data);
      return store.accessToken();
    }).finally(() => {
      refreshing = null;
    });
    return refreshing;
  }

  const auth: Middleware = {
    async onRequest({ request }) {
      const token = store.accessToken() ?? (await refresh());
      if (token) request.headers.set("Authorization", `Bearer ${token}`);
      return request;
    },
    onResponse({ response }) {
      // the session was ended elsewhere (logout, block, delete): sign out here too
      if (response.status === 401) store.clear();
      return response;
    },
  };
  client.use(auth);

  return {
    client,
    store,
    async login(username, password) {
      const body = await unwrap(bare.POST("/api/v1/login/native", { body: { username, password } }));
      if (!body.data?.accessToken) throw new ApiError(500, { message: "login response without tokens" });
      store.set(body.data);
    },
    async googleClientId() {
      const body = await unwrap(bare.GET("/api/v1/login/google"));
      return body.data?.clientId ?? "";
    },
    async loginWithGoogle(idToken) {
      const body = await unwrap(bare.POST("/api/v1/login/google", { body: { idToken } }));
      if (!body.data?.accessToken) throw new ApiError(500, { message: "login response without tokens" });
      store.set(body.data);
    },
    async restore() {
      return (store.accessToken() ?? (await refresh())) !== null;
    },
    async token() {
      return store.accessToken() ?? (await refresh());
    },
    async logout() {
      try {
        await client.POST("/api/v1/logout");
      } finally {
        store.clear();
      }
    },
  };
}
