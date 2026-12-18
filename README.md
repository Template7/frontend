# Template7 frontend

The web apps for the [Template7 backend](https://github.com/Template7/backend):

| App | Path | Dev URL | For |
|:--|:--|:--|:--|
| User | `apps/user` | http://localhost:5180 | wallets, history, transfers, deposit and withdrawal requests, profile |
| Admin | `apps/admin` | http://localhost:5181 | dashboard, request review, users, audit log |

They are two separate apps so the admin app can run on its own origin and be locked down (IP allowlist, VPN) at the ingress, and no admin code is shipped to users.

## Stack

React 19, TypeScript, Vite, TanStack Router and Query, Tailwind CSS. pnpm workspaces:

```
apps/user      user app
apps/admin     admin app
packages/api   typed API client generated from the backend's Swagger spec, token handling
packages/ui    shared components and formatting
nginx/         nginx config for the images
```

## Develop

Needs Node 24 and a backend on http://localhost:8080 (see the [deployment repo](https://github.com/Template7/deployment)).

```sh
corepack enable          # provides the pnpm version pinned in package.json
pnpm install
pnpm dev:user            # http://localhost:5180
pnpm dev:admin           # http://localhost:5181
```

The dev server forwards `/api` (and in the admin app `/admin/v1`) to the backend, because the backend sends no CORS headers. Point it elsewhere with `BACKEND_URL=http://host:port pnpm dev:user`.

Both apps also forward `/chat` to the [assistant](https://github.com/Template7/chatbot) on `http://localhost:8090` (`CHATBOT_URL` overrides). Without it running, the Assistant panel says it's unavailable and the rest of the app works as usual.

### Assistant

The panel itself is shared, in `packages/chat`. Each app supplies its own draft cards and confirm actions.

**✦ Assistant** in the user app's sidebar opens a chat panel on the right. The conversation stays while you move between pages. The assistant answers from the user's own wallets, history and requests. It can also prepare a transfer, deposit request or withdraw request, which appears as a card with **Confirm** and **Discard**. The app sends the real request (a transfer carries an idempotency key) only when the user confirms. The chatbot itself never moves money.

**✦ Assistant** in the admin app answers about the dashboard, users, any wallet, requests and the audit log. It can also prepare an approval, a rejection (with the reason the user will see) or an account-status change, each as a card the admin confirms. Block and Reject buttons are red.

Users are created in the admin app. A new user can sign in at once and see their wallets, but can't move money or see history until an admin sets them to `activated`.

```sh
pnpm typecheck
pnpm test
pnpm build
```

## API client

`packages/api/src/schema.d.ts` is generated from the backend's `docs/swagger.json`. After the backend's API changes:

```sh
pnpm gen:api                                              # from the backend's develop branch
SWAGGER=../backend/docs/swagger.json pnpm gen:api         # or from a local checkout
```

Then fix whatever no longer typechecks, and commit the new schema.

Calls go through `api.client` (an [openapi-fetch](https://openapi-ts.dev/openapi-fetch/) client): paths, parameters and bodies are typed, and `unwrap()` turns a failure into an `ApiError` with the backend's code and request id. Money calls that accept one get an `Idempotency-Key`, kept per intended transfer, so a retried submit is carried out only once.

### Sessions

- The access token (10 minutes) is kept in memory only, and refreshed shortly before it expires.
- The user app keeps the refresh token in `sessionStorage`: a reload of the tab stays signed in, but a new tab asks to sign in again.
- The admin app keeps it in `localStorage`: all tabs share one session, also after the browser is closed and reopened, until it expires. Signing out in one tab signs out all of them.
- Refreshes are made one at a time, across tabs too: each refresh token works once, and the backend ends the session if one is reused.
- Any 401 from the backend (logout elsewhere, blocked, deleted) signs the app out.
- The admin app signs in with Google only, by redirect; no Google script runs in the app. The backend checks the ID token and accepts only the Google accounts in its `auth.google.adminEmails`. For this to work, the OAuth client must list the admin app's address with a trailing slash (in development `http://localhost:5181/`) as an authorized redirect URI.

**Planned:** move the refresh token to an `httpOnly` cookie set by the backend, so script injected into the page can't read it.

## Images

One Dockerfile builds either app as static files served by unprivileged nginx on port 8080:

```sh
docker build --build-arg APP=user  -t template7-frontend-user .
docker build --build-arg APP=admin -t template7-frontend-admin .
docker run -p 8080:8080 -e BACKEND_URL=http://host.docker.internal:8080 template7-frontend-admin
```

nginx serves the app with a strict Content-Security-Policy, caches hashed assets for a year, forwards `/api` (and `/admin/v1` in the admin image) to `BACKEND_URL` (default `http://backend:8080`), and answers `/healthz`. In both images, `/chat` streams to `CHATBOT_URL` (e.g. `http://chatbot:8090`). When `CHATBOT_URL` is unset, `/chat` answers 404, so the image still starts where the assistant isn't deployed.
