import { navLink, SidebarShell } from "@t7/ui";
import { createRootRoute, createRoute, createRouter, Link, Outlet } from "@tanstack/react-router";
import { api } from "./api";
import { AuditPage } from "./pages/audit";
import { DashboardPage } from "./pages/dashboard";
import { RequestsPage } from "./pages/requests";
import { UserPage } from "./pages/user";
import { UsersPage } from "./pages/users";

function Layout() {
  const links = [
    ["/", "Dashboard"],
    ["/requests", "Requests"],
    ["/users", "Users"],
    ["/audit", "Audit log"],
  ] as const;
  return (
    <SidebarShell
      title="Template7 Admin"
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

const routeTree = root.addChildren([
  createRoute({ getParentRoute: () => root, path: "/", component: DashboardPage }),
  createRoute({ getParentRoute: () => root, path: "/requests", component: RequestsPage }),
  createRoute({ getParentRoute: () => root, path: "/users", component: UsersPage }),
  createRoute({ getParentRoute: () => root, path: "/users/$userId", component: UserPage }),
  createRoute({ getParentRoute: () => root, path: "/audit", component: AuditPage }),
]);

export const router = createRouter({ routeTree, defaultPreload: "intent" });

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
