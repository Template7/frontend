import { createApi, createTokenStore } from "@t7/api";
import { useSyncExternalStore } from "react";
import { googleSignInUrl, readGoogleAnswer } from "./google";

// localStorage: a new tab is signed in already
export const api = createApi({ store: createTokenStore("t7.admin.refreshToken", localStorage) });
export const client = api.client;

export function useSignedIn(): boolean {
  return useSyncExternalStore(api.store.subscribe, () => api.store.refreshToken() !== null);
}

/** Leaves for Google's sign-in page; it comes back to finishGoogleSignIn. */
export async function startGoogleSignIn(): Promise<void> {
  const clientId = await api.googleClientId();
  if (!clientId) throw new Error("Google sign-in isn't set up on this server.");
  location.assign(googleSignInUrl(clientId, location.origin));
}

/** Completes the sign-in if Google just sent the browser here. */
export async function finishGoogleSignIn(): Promise<void> {
  const { hash } = location;
  let idToken: string | null;
  try {
    idToken = readGoogleAnswer(hash);
  } finally {
    // keep the token out of the address bar and history
    if (/[#&](id_token|error)=/.test(hash)) history.replaceState(null, "", location.pathname + location.search);
  }
  if (idToken) await api.loginWithGoogle(idToken);
}
