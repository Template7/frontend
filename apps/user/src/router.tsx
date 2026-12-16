import { Alert, cn, navLink, SidebarShell } from "@t7/ui";
import { useQuery } from "@tanstack/react-query";
import { createRootRoute, createRoute, createRouter, Link, Outlet } from "@tanstack/react-router";
import { useState } from "react";
import { api } from "./api";
import { ChatPanel } from "./chat/chat-panel";
import { ProfilePage } from "./pages/profile";
import { RequestsPage } from "./pages/requests";
import { TransferPage } from "./pages/transfer";
import { WalletPage } from "./pages/wallet";
import { WalletsPage } from "./pages/wallets";
import { meQuery } from "./queries";

function Layout() {
  const me = useQuery(meQuery);
  const [chatOpen, setChatOpen] = useState(false);
  // mounted on first open, then kept (hidden when closed) so the conversation survives
  const [chatUsed, setChatUsed] = useState(false);
  // until an admin activates the account, the backend refuses money and history
  const waiting = me.data?.status !== undefined && me.data.status !== "activated";
  const links = (
    [
      ["/", "Wallets", true],
      ["/transfer", "Transfer", false],
      ["/requests", "Deposits & withdrawals", false],
      ["/profile", "Profile", true],
    ] as const
  ).filter(([, , always]) => always || !waiting);
  return (
    <SidebarShell
      title="Template7"
      user={me.data?.nickname || me.data?.email}
      onLogout={() => void api.logout()}
      nav={
        <>
          {links.map(([to, label]) => (
            <Link key={to} to={to} className={navLink.className} activeProps={{ className: navLink.activeClassName }} activeOptions={{ exact: to === "/" }}>
              {label}
            </Link>
          ))}
          <button
            type="button"
            aria-pressed={chatOpen}
            className={cn("mt-4 text-left", navLink.className, chatOpen && navLink.activeClassName)}
            onClick={() => {
              setChatUsed(true);
              setChatOpen((o) => !o);
            }}
          >
            ✦ Assistant
          </button>
        </>
      }
      aside={chatUsed ? <ChatPanel onClose={() => setChatOpen(false)} /> : undefined}
      asideOpen={chatOpen}
    >
      {waiting && (
        <div className="mb-4">
          <Alert tone="info">
            Your account is waiting for an admin to activate it. Until then you can see your wallets, but not move money or see their history.
          </Alert>
        </div>
      )}
      <Outlet />
    </SidebarShell>
  );
}

const root = createRootRoute({ component: Layout });

const str = (v: unknown) => (typeof v === "string" && v ? v : undefined);

const routeTree = root.addChildren([
  createRoute({ getParentRoute: () => root, path: "/", component: WalletsPage }),
  createRoute({ getParentRoute: () => root, path: "/wallets/$walletId", component: WalletPage }),
  createRoute({
    getParentRoute: () => root,
    path: "/transfer",
    validateSearch: (s: Record<string, unknown>) => ({ from: str(s.from) }),
    component: TransferPage,
  }),
  createRoute({ getParentRoute: () => root, path: "/requests", component: RequestsPage }),
  createRoute({ getParentRoute: () => root, path: "/profile", component: ProfilePage }),
]);

export const router = createRouter({ routeTree, defaultPreload: "intent" });

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
