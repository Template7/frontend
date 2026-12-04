import { navLink, SidebarShell } from "@t7/ui";
import { useQuery } from "@tanstack/react-query";
import { createRootRoute, createRoute, createRouter, Link, Outlet } from "@tanstack/react-router";
import { api } from "./api";
import { ProfilePage } from "./pages/profile";
import { RequestsPage } from "./pages/requests";
import { TransferPage } from "./pages/transfer";
import { WalletPage } from "./pages/wallet";
import { WalletsPage } from "./pages/wallets";
import { meQuery } from "./queries";

function Layout() {
  const me = useQuery(meQuery);
  const links = [
    ["/", "Wallets"],
    ["/transfer", "Transfer"],
    ["/requests", "Deposits & withdrawals"],
    ["/profile", "Profile"],
  ] as const;
  return (
    <SidebarShell
      title="Template7"
      user={me.data?.nickname || me.data?.email}
      onLogout={() => void api.logout()}
      nav={links.map(([to, label]) => (
        <Link key={to} to={to} className={navLink.className} activeProps={{ className: navLink.activeClassName }} activeOptions={{ exact: to === "/" }}>
          {label}
        </Link>
      ))}
    >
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
