// Sign-in with Google by redirect (OpenID Connect, response_type=id_token): Google sends
// the browser back with an ID token in the URL fragment, which never reaches a server log.
// No Google script runs in this app, so its Content-Security-Policy stays "self" only.
// The backend verifies the token and decides which accounts may sign in.

const NONCE_KEY = "t7.admin.googleNonce";

type NonceStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** The Google page to send the browser to. Remembers a nonce that the returned token must carry. */
export function googleSignInUrl(clientId: string, origin: string, storage: NonceStorage = sessionStorage): string {
  const nonce = crypto.randomUUID();
  storage.setItem(NONCE_KEY, nonce);
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: `${origin}/`, // must be registered for the OAuth client
    response_type: "id_token",
    scope: "openid email",
    nonce,
    prompt: "select_account",
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params}`;
}

/**
 * Reads Google's answer from the URL fragment: the ID token, or null when the page wasn't
 * opened by Google. Throws when the sign-in was cancelled, or wasn't started in this tab.
 */
export function readGoogleAnswer(hash: string, storage: NonceStorage = sessionStorage): string | null {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  const idToken = params.get("id_token");
  if (!idToken && !params.has("error")) return null;

  const nonce = storage.getItem(NONCE_KEY);
  storage.removeItem(NONCE_KEY);
  if (!idToken) {
    throw new Error(params.get("error") === "access_denied" ? "Google sign-in was cancelled." : "Google sign-in failed. Try again.");
  }
  if (!nonce || claim(idToken, "nonce") !== nonce) throw new Error("Google sign-in failed. Try again.");
  return idToken;
}

/** One claim of a JWT, unverified: the backend checks the signature. */
function claim(jwt: string, name: string): unknown {
  try {
    const payload = (jwt.split(".")[1] ?? "").replace(/-/g, "+").replace(/_/g, "/");
    return (JSON.parse(atob(payload)) as Record<string, unknown>)[name];
  } catch {
    return undefined;
  }
}
