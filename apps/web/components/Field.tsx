import type { ReactNode } from "react";

export const inputClass =
  "w-full rounded-md border border-[var(--pt-control)] bg-[var(--pt-surface)] px-3 py-2 disabled:opacity-50";

export function Field({ id, label, children, hint }: { id: string; label: string; children: ReactNode; hint?: string }) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium">{label}</label>
      {children}
      {hint && <p className="text-xs text-[var(--pt-muted)]">{hint}</p>}
    </div>
  );
}

export function Notice({ kind, children, testId }: { kind: "error" | "ok"; children: ReactNode; testId?: string }) {
  return (
    <p role={kind === "error" ? "alert" : "status"} data-testid={testId}
      className={`rounded-md p-3 text-sm ${kind === "error" ? "bg-[var(--pt-warn-bg)]" : "bg-[var(--pt-ok-bg)]"}`}>
      {children}
    </p>
  );
}
