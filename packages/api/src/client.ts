import createClient, { type Middleware } from "openapi-fetch";
import { ApiError, unwrap } from "./errors";
import type { components, paths } from "./schema";
import type { TokenStore } from "./tokens";

type UserInfo = components["schemas"]["types.HttpUserInfoRespData"];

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
  /**
   * Signs in. With allow, the session is kept only if allow accepts the account (e.g. its
   * role); otherwise it is ended and the login fails with 403, before anything is stored.
   */
  login(username: string, password: string, allow?: (me: UserInfo) => boolean): Promise<void>;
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

  // one refresh at a time: each refresh token works only once, and a second use ends the session
  let refreshing: Promise<string | null> | null = null;

  function refresh(): Promise<string | null> {
    refreshing ??= (async () => {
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
    })().finally(() => {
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
    async login(username, password, allow) {
      const body = await unwrap(bare.POST("/api/v1/login/native", { body: { username, password } }));
      if (!body.data?.accessToken) throw new ApiError(500, { message: "login response without tokens" });
      if (allow) {
        const headers = { Authorization: `Bearer ${body.data.accessToken}` };
        try {
          const me = await unwrap(bare.GET("/api/v1/me", { headers }));
          if (!me.data || !allow(me.data)) throw new ApiError(403, { message: "This account can't sign in here." });
        } catch (e) {
          await bare.POST("/api/v1/logout", { headers }).catch(() => {});
          throw e;
        }
      }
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
