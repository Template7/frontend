import { createApi, createTokenStore } from "@t7/api";
import { useSyncExternalStore } from "react";

export const api = createApi({ store: createTokenStore("t7.user.refreshToken") });
export const client = api.client;

export function useSignedIn(): boolean {
  return useSyncExternalStore(api.store.subscribe, () => api.store.refreshToken() !== null);
}
