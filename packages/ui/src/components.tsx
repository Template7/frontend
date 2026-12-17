import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from "react";
import { cn } from "./cn";

const buttonStyles = {
  primary: "bg-neutral-100 text-neutral-900 hover:bg-white",
  secondary: "bg-neutral-900 text-neutral-300 ring-1 ring-neutral-700 hover:bg-neutral-800",
  danger: "bg-red-600 text-white hover:bg-red-500",
  ghost: "text-neutral-400 hover:bg-neutral-800",
  dangerGhost: "text-red-400 hover:bg-red-500/10",
};

export function Button({
  variant = "primary",
  size = "md",
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof buttonStyles; size?: "sm" | "md" }) {
  return (
    <button
      type="button"
      className={cn(
        "inline-flex items-center justify-center gap-1.5 rounded-md font-medium transition-colors",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-300",
        "disabled:cursor-not-allowed disabled:opacity-50",
        size === "sm" ? "px-2.5 py-1 text-xs" : "px-3.5 py-2 text-sm",
        buttonStyles[variant],
        className,
      )}
      {...props}
    />
  );
}

const fieldStyles =
  "block w-full rounded-md border-0 bg-neutral-900 px-3 py-2 text-sm ring-1 ring-neutral-700 ring-inset " +
  "placeholder:text-neutral-500 focus:ring-2 focus:ring-neutral-400 focus:outline-none";

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn(fieldStyles, className)} {...props} />;
}

/**
 * A native select with its own chevron, so text and arrow sit the same in every browser.
 * className sizes the box (e.g. a width); dense is the small size for toolbars and tables.
 */
export function Select({ className, dense, ...props }: SelectHTMLAttributes<HTMLSelectElement> & { dense?: boolean }) {
  return (
    <div className={cn("relative", className)}>
      <select
        className={cn(
          "block w-full appearance-none rounded-md border-0 bg-neutral-900 pr-8 ring-1 ring-neutral-700 ring-inset",
          "focus:ring-2 focus:ring-neutral-400 focus:outline-none disabled:opacity-50",
          "text-sm", dense ? "h-8 pl-2.5" : "h-9 pl-3",
        )}
        {...props}
      />
      <svg
        aria-hidden="true"
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        className="pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2 text-neutral-400"
      >
        <path d="M4 6l4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block space-y-1">
      <span className="text-sm font-medium text-neutral-300">{label}</span>
      {children}
      {hint && <span className="block text-xs text-neutral-400">{hint}</span>}
    </label>
  );
}

export function Card({ title, actions, className, children }: {
  title?: ReactNode;
  actions?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={cn("rounded-lg bg-neutral-900 shadow-sm ring-1 ring-neutral-800", className)}>
      {(title || actions) && (
        <header className="flex min-h-12 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-neutral-800 px-5 py-2">
          <h2 className="min-w-0 text-sm font-semibold text-neutral-100">{title}</h2>
          {actions && <div className="flex items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className="p-5">{children}</div>
    </section>
  );
}

export function Stat({ label, value, sub }: { label: string; value: ReactNode; sub?: ReactNode }) {
  return (
    <div className="rounded-lg bg-neutral-900 p-5 shadow-sm ring-1 ring-neutral-800">
      <div className="text-sm text-neutral-400">{label}</div>
      <div className="mt-1 text-2xl font-semibold tabular-nums">{value}</div>
      {sub && <div className="mt-1 text-xs text-neutral-400">{sub}</div>}
    </div>
  );
}

const badgeTones = {
  gray: "bg-neutral-800 text-neutral-300",
  green: "bg-emerald-500/10 text-emerald-400 ring-emerald-500/20",
  yellow: "bg-amber-400/10 text-amber-300 ring-amber-400/20",
  red: "bg-red-500/10 text-red-400 ring-red-500/20",
  blue: "bg-white/10 text-neutral-200 ring-white/20",
};

export function Badge({ tone = "gray", children }: { tone?: keyof typeof badgeTones; children: ReactNode }) {
  return (
    <span className={cn("inline-flex rounded-md px-2 py-0.5 text-xs font-medium ring-1 ring-inset ring-transparent", badgeTones[tone])}>
      {children}
    </span>
  );
}

/** Colours a user or request status consistently in both apps. */
export function StatusBadge({ status }: { status: string | undefined }) {
  const tone =
    status === "activated" || status === "approved" ? "green"
    : status === "pending" || status === "initialized" ? "yellow"
    : status === "blocked" || status === "rejected" ? "red"
    : "gray";
  return <Badge tone={tone}>{status ?? "unknown"}</Badge>;
}

export function Alert({ tone = "error", children }: { tone?: "error" | "success" | "info"; children: ReactNode }) {
  const styles = {
    error: "bg-red-500/10 text-red-300 ring-red-500/30",
    success: "bg-emerald-500/10 text-emerald-300 ring-emerald-500/30",
    info: "bg-white/5 text-neutral-200 ring-white/15",
  };
  return (
    <div role={tone === "error" ? "alert" : "status"} className={cn("rounded-md px-3 py-2 text-sm ring-1", styles[tone])}>
      {children}
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="py-6 text-center text-sm text-neutral-400">{children}</p>;
}

export function Table({ head, children }: { head: ReactNode[]; children: ReactNode }) {
  return (
    <div className="-mx-5 overflow-x-auto">
      <table className="min-w-full divide-y divide-neutral-800 text-sm">
        <thead>
          <tr>
            {head.map((h, i) => (
              <th key={i} className="px-5 py-2 text-left text-xs font-medium tracking-wide text-neutral-400 uppercase">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-neutral-800/60">{children}</tbody>
      </table>
    </div>
  );
}

export function Td({ className, children, colSpan }: { className?: string; children?: ReactNode; colSpan?: number }) {
  return <td colSpan={colSpan} className={cn("px-5 py-2.5 whitespace-nowrap", className)}>{children}</td>;
}

/** The footer of a cursor-paged list. */
export function LoadMore({ hasMore, loading, onClick }: { hasMore: boolean; loading: boolean; onClick(): void }) {
  if (!hasMore) return null;
  return (
    <div className="pt-4 text-center">
      <Button variant="secondary" size="sm" onClick={onClick} disabled={loading}>
        {loading ? "Loading…" : "Load more"}
      </Button>
    </div>
  );
}

/** Shows a query's loading or error state, or its content once loaded. */
export function Loadable({ loading, error, children }: { loading: boolean; error: string | null; children: ReactNode }) {
  if (error) return <Alert>{error}</Alert>;
  if (loading) return <p className="py-6 text-center text-sm text-neutral-400">Loading…</p>;
  return <>{children}</>;
}
