import type { assetChecklist } from "@proptech/api-client";
import { type MessageKey } from "@proptech/i18n";

import { StatusChip } from "@/components/WorkspaceShell";

/** The card on the property page that each checklist step is done in. */
export const STEP_TARGET = { deed: "#deed", deedPhoto: "#deed-docs-h", place: "#location-h", siteFacts: "#site-facts-h", valuation: "#valuation-h" };

/** What the record still needs: done or to do in words (never colour alone), each step linking to its card. */
export function NextSteps({ items, m }: { items: ReturnType<typeof assetChecklist>; m: (k: MessageKey) => string }) {
  const done = items.filter((i) => i.done).length;
  if (done === items.length) return (
    <p className="rounded-lg border border-[var(--pt-line)] bg-[var(--pt-surface)] px-4 py-3 text-sm font-semibold" data-testid="asset-complete">
      {m("assetComplete")}</p>
  );
  return (
    <section className="rounded-lg border border-[var(--pt-line)] bg-[var(--pt-surface)] p-4" aria-labelledby="next-steps-h" data-testid="asset-next">
      <h2 id="next-steps-h" className="font-semibold">{m("assetNextSteps")} <span className="text-sm font-normal text-[var(--pt-muted)]" data-numeric>{done} / {items.length}</span></h2>
      <ol className="mt-2 grid gap-2 sm:grid-cols-2 xl:grid-cols-5">
        {items.map((i) => (
          <li key={i.key} data-testid={`next-${i.key}`} data-done={i.done}>
            {/* The whole step is the link: a large target on a phone, one row there and a small card from 640 px. */}
            <a href={STEP_TARGET[i.key]} className="flex h-full min-h-11 items-center gap-2 rounded-md border border-[var(--pt-line)] px-3 py-2 sm:flex-col sm:items-start">
              <StatusChip tone={i.done ? "ok" : "muted"}>{m(i.done ? "chkDone" : "chkTodo")}</StatusChip>
              <span className={i.done ? "text-sm" : "text-sm font-semibold text-[var(--pt-brand)] underline"}>
                {m(`chk_${i.key}` as MessageKey)}
                {i.state === "REVIEW_REQUIRED" || i.state === "DECLINED" ? ` · ${m(`chk_valuation_${i.state}` as MessageKey)}` : ""}
              </span>
            </a>
          </li>
        ))}
      </ol>
    </section>
  );
}
