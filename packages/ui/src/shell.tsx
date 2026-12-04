import { useState, type FormEvent, type ReactNode } from "react";
import { Alert, Button, Field, Input } from "./components";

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
      <form onSubmit={submit} className="w-full max-w-sm space-y-5 rounded-lg bg-white p-8 shadow-sm ring-1 ring-slate-200">
        <h1 className="text-xl font-semibold">{title}</h1>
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

export function AppShell({ title, nav, user, onLogout, children }: {
  title: string;
  nav: ReactNode;
  user?: ReactNode;
  onLogout(): void;
  children: ReactNode;
}) {
  return (
    <div className="min-h-screen">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-6 px-4">
          <span className="font-semibold">{title}</span>
          <nav className="flex flex-1 items-center gap-1 text-sm">{nav}</nav>
          {user && <span className="text-sm text-slate-500">{user}</span>}
          <Button variant="ghost" size="sm" onClick={onLogout}>Sign out</Button>
        </div>
      </header>
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6">{children}</main>
    </div>
  );
}

/** Tailwind classes for a nav link; pass as the router link's className and activeProps. */
export const navLink = {
  className: "rounded-md px-3 py-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900",
  activeClassName: "bg-slate-100 font-medium text-slate-900",
};

export function PageTitle({ children, actions }: { children: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex items-center justify-between">
      <h1 className="text-lg font-semibold">{children}</h1>
      {actions && <div className="flex gap-2">{actions}</div>}
    </div>
  );
}
