import { useState, type FormEvent, type ReactNode } from "react";
import logoUrl from "./assets/logo.png";
import markUrl from "./assets/mark.png";
import { cn } from "./cn";
import { Alert, Button, Field, Input } from "./components";

/** The Template7 symbol, for small places (headers, sidebar). */
export function Mark({ className = "size-8" }: { className?: string }) {
  return <img src={markUrl} alt="" className={`rounded-md ${className}`} />;
}

export function LoginPage({ title, onLogin }: { title: string; onLogin(username: string, password: string): Promise<void> }) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    try {
      await onLogin(String(form.get("username")), String(form.get("password")));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <form onSubmit={submit} className="w-full max-w-sm space-y-5 rounded-lg bg-neutral-900 p-8 shadow-sm ring-1 ring-neutral-800">
        <img src={logoUrl} alt="Template7" className="mx-auto size-28 rounded-lg" />
        <h1 className="text-center text-lg font-semibold">{title}</h1>
        {error && <Alert>{error}</Alert>}
        <Field label="Username">
          <Input name="username" autoComplete="username" required autoFocus />
        </Field>
        <Field label="Password">
          <Input name="password" type="password" autoComplete="current-password" required />
        </Field>
        <Button type="submit" className="w-full" disabled={busy}>
          {busy ? "Signing in…" : "Sign in"}
        </Button>
      </form>
    </main>
  );
}

/** The sign-in page of an app that only takes Google accounts; onLogin leaves for Google. */
export function GoogleLoginPage({ title, error: initialError, onLogin }: {
  title: string;
  /** Why the sign-in that just came back from Google failed. */
  error?: string;
  onLogin(): Promise<void>;
}) {
  const [error, setError] = useState(initialError);
  const [busy, setBusy] = useState(false);

  async function start() {
    setBusy(true);
    setError(undefined);
    try {
      await onLogin();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-sm space-y-5 rounded-lg bg-neutral-900 p-8 shadow-sm ring-1 ring-neutral-800">
        <img src={logoUrl} alt="Template7" className="mx-auto size-28 rounded-lg" />
        <h1 className="text-center text-lg font-semibold">{title}</h1>
        {error && <Alert>{error}</Alert>}
        <Button className="w-full" onClick={start} disabled={busy} autoFocus>
          {busy ? "Opening Google…" : "Sign in with Google"}
        </Button>
      </div>
    </main>
  );
}

export function AppShell({ title, nav, user, onLogout, children }: {
  title: string;
  nav: ReactNode;
  user?: ReactNode;
  onLogout(): void;
  children: ReactNode;
}) {
  return (
    <div className="min-h-screen">
      <header className="border-b border-neutral-800 bg-neutral-900">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-6 px-4">
          <span className="flex items-center gap-2.5 font-semibold"><Mark />{title}</span>
          <nav className="flex flex-1 items-center gap-1 text-sm">{nav}</nav>
          {user && <span className="text-sm text-neutral-400">{user}</span>}
          <Button variant="ghost" size="sm" onClick={onLogout}>Sign out</Button>
        </div>
      </header>
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6">{children}</main>
    </div>
  );
}

/** AppShell with the navigation down the left side. */
export function SidebarShell({ title, nav, user, onLogout, aside, asideOpen = true, children }: {
  title: string;
  nav: ReactNode;
  user?: ReactNode;
  onLogout(): void;
  /** A panel docked on the right (e.g. the assistant). Kept mounted while closed, so its state survives. */
  aside?: ReactNode;
  asideOpen?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 flex h-screen w-56 shrink-0 flex-col border-r border-neutral-800 bg-neutral-900">
        <div className="flex h-14 items-center gap-2.5 px-4 font-semibold">
          <Mark />
          {title}
        </div>
        <nav className="flex flex-1 flex-col gap-1 px-3 py-2 text-sm">{nav}</nav>
        <div className="space-y-2 border-t border-neutral-800 p-3">
          {user && <div className="truncate px-3 text-sm text-neutral-400">{user}</div>}
          <Button variant="ghost" size="sm" className="w-full justify-start px-3" onClick={onLogout}>Sign out</Button>
        </div>
      </aside>
      <main className="min-w-0 flex-1">
        <div className="mx-auto max-w-6xl space-y-6 px-6 py-6">{children}</div>
      </main>
      {aside && (
        <aside className={cn("sticky top-0 h-screen w-96 shrink-0 border-l border-neutral-800 bg-neutral-950", !asideOpen && "hidden")}>
          {aside}
        </aside>
      )}
    </div>
  );
}

/** Tailwind classes for a nav link; pass as the router link's className and activeProps. */
export const navLink = {
  className: "rounded-md px-3 py-1.5 text-neutral-400 hover:bg-neutral-800 hover:text-neutral-100",
  activeClassName: "bg-neutral-800 font-medium text-neutral-100",
};

export function PageTitle({ children, actions }: { children: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex items-center justify-between">
      <h1 className="text-lg font-semibold">{children}</h1>
      {actions && <div className="flex gap-2">{actions}</div>}
    </div>
  );
}
