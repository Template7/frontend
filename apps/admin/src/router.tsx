import { cn, navLink, SidebarShell } from "@t7/ui";
import { createRootRoute, createRoute, createRouter, Link, Outlet } from "@tanstack/react-router";
import { useState } from "react";
import { api } from "./api";
import { AdminChat } from "./chat";
import { AuditPage } from "./pages/audit";
import { DashboardPage } from "./pages/dashboard";
import { RequestsPage } from "./pages/requests";
import { UserPage } from "./pages/user";
import { UsersPage } from "./pages/users";

function Layout() {
  const [chatOpen, setChatOpen] = useState(false);
  // mounted on first open, then kept (hidden when closed) so the conversation survives
  const [chatUsed, setChatUsed] = useState(false);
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
      aside={chatUsed ? <AdminChat onClose={() => setChatOpen(false)} /> : undefined}
      asideOpen={chatOpen}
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
