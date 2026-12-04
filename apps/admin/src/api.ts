import { createApi, createTokenStore } from "@t7/api";
import { useSyncExternalStore } from "react";

export const api = createApi({ store: createTokenStore("t7.admin.refreshToken") });
export const client = api.client;

export function useSignedIn(): boolean {
  return useSyncExternalStore(api.store.subscribe, () => api.store.refreshToken() !== null);
}

export function adminLogin(username: string, password: string): Promise<void> {
  return api.login(username, password, (me) => me.role === "admin");
}
