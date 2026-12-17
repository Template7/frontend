import { describe, expect, it, vi } from "vitest";
import { createApi } from "./client";
import { ApiError, unwrap } from "./errors";
import { createTokenStore } from "./tokens";

function memoryStorage() {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  };
}

const tokens = (n: number) => ({
  code: 3000,
  data: { accessToken: `a${n}`, refreshToken: `r${n}`, expiresIn: 600, refreshExpiresIn: 604800, tokenType: "Bearer" },
});

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

function setup(handler: (req: Request) => Response | Promise<Response>) {
  const fetch = vi.fn(async (input: Request) => handler(input));
  const store = createTokenStore("t", memoryStorage());
  const api = createApi({ store, baseUrl: "http://be", fetch: fetch as unknown as typeof globalThis.fetch });
  return { api, store, fetch };
}

describe("createApi", () => {
  it("logs in and sends the access token", async () => {
    const { api, fetch } = setup((req) => {
      if (req.url.endsWith("/login/native")) return json(200, tokens(1));
      expect(req.headers.get("Authorization")).toBe("Bearer a1");
      return json(200, { code: 3000, data: { userId: "u" } });
    });
    await api.login("admin", "password");
    await unwrap(api.client.GET("/api/v1/me"));
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("throws the backend's error on a failed login", async () => {
    const { api, store } = setup(() => json(403, { code: 1045, message: "account blocked", requestId: "rid" }));
    const err = await api.login("x", "y").catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ status: 403, code: 1045, requestId: "rid" });
    expect(store.refreshToken()).toBeNull();
  });

  it("signs in with a Google ID token", async () => {
    const { api, store } = setup(async (req) => {
      expect(new URL(req.url).pathname).toBe("/api/v1/login/google");
      if (req.method === "GET") return json(200, { code: 3000, data: { clientId: "cid" } });
      expect(await req.json()).toEqual({ idToken: "jwt" });
      return json(200, tokens(1));
    });
    expect(await api.googleClientId()).toBe("cid");
    await api.loginWithGoogle("jwt");
    expect(store.accessToken()).toBe("a1");
  });

  it("stores nothing when the Google account is refused", async () => {
    const { api, store } = setup(() => json(403, { code: 1069, message: "this Google account can't sign in here" }));
    await expect(api.loginWithGoogle("jwt")).rejects.toMatchObject({ status: 403, code: 1069 });
    expect(store.refreshToken()).toBeNull();
  });

  it("refreshes once for concurrent requests", async () => {
    let refreshes = 0;
    const { api, store } = setup(async (req) => {
      if (req.url.endsWith("/login/refresh")) {
        refreshes++;
        expect(await req.json()).toEqual({ refreshToken: "r1" });
        return json(200, tokens(2));
      }
      expect(req.headers.get("Authorization")).toBe("Bearer a2");
      return json(200, { code: 3000, data: [] });
    });
    store.set(tokens(1).data, Date.now() - 600_000); // access token already expired
    await Promise.all([api.client.GET("/api/v1/me/wallets"), api.client.GET("/api/v1/me/wallets")]);
    expect(refreshes).toBe(1);
    expect(store.refreshToken()).toBe("r2");
  });

  it("refreshes one tab at a time when tabs share the session", async () => {
    const storage = memoryStorage();
    storage.setItem("shared", "r1");
    let next = 2;
    const fetch = vi.fn(async (req: Request) => {
      // each refresh token works once
      expect(await req.json()).toEqual({ refreshToken: `r${next - 1}` });
      await new Promise((r) => setTimeout(r, 10));
      return json(200, tokens(next++));
    });
    const tab = () =>
      createApi({
        store: createTokenStore("shared", storage),
        baseUrl: "http://be",
        fetch: fetch as unknown as typeof globalThis.fetch,
      });
    expect(await Promise.all([tab().restore(), tab().restore(), tab().restore()])).toEqual([true, true, true]);
    expect(storage.getItem("shared")).toBe("r4");
  });

  it("signs out when the refresh token is refused", async () => {
    const { api, store } = setup(() => json(401, { code: 1030, message: "invalid token" }));
    store.set(tokens(1).data, Date.now() - 600_000);
    const listener = vi.fn();
    store.subscribe(listener);
    expect(await api.restore()).toBe(false);
    expect(store.refreshToken()).toBeNull();
    expect(listener).toHaveBeenCalled();
  });

  it("signs out when a route answers 401", async () => {
    const { api, store } = setup(() => json(401, { code: 1030 }));
    store.set(tokens(1).data);
    await api.client.GET("/api/v1/me");
    expect(store.accessToken()).toBeNull();
  });

  it("clears the session on logout even if the call fails", async () => {
    const { api, store } = setup(() => {
      throw new TypeError("offline");
    });
    store.set(tokens(1).data);
    await expect(api.logout()).rejects.toThrow("offline");
    expect(store.refreshToken()).toBeNull();
  });
});
