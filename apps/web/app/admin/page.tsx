"use client";

import type { StaffInbox } from "@proptech/api-client";
import { t, type Lang, type MessageKey } from "@proptech/i18n";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { bff, errorKey, type ErrorKey } from "@/components/bff";
import { when } from "@/components/DocumentsPanel";
import { LoadFailed } from "@/components/LoadFailed";
import { AdminPage } from "@/components/staff/AdminPage";

// True counts from one call (WP-0120, GET /admin/inbox), in the order staff work them.
const QUEUES: { name: StaffInbox["queues"][number]["queue"]; key: MessageKey; href: string }[] = [
  { name: "mandates", key: "queueMandates", href: "/admin/verification" },
  { name: "organizations", key: "queueOrganizations", href: "/admin/verification" },
  { name: "asset_claims", key: "queueAssetClaims", href: "/admin/assets" },
  { name: "link_requests", key: "queueAssetRequests", href: "/admin/assets" },
];

/** The administration dashboard (WP-0118, slice S2): what is waiting, and since when, one row per queue. */
export default function AdminDashboard() {
  return <AdminPage title="staffNavDashboard">{({ lang }) => <Waiting lang={lang} />}</AdminPage>;
}

function Waiting({ lang }: { lang: Lang }) {
  const m = (k: MessageKey) => t(lang, k);
  const [inbox, setInbox] = useState<StaffInbox | null>(null);
  const [failed, setFailed] = useState<ErrorKey | null>(null);
  const load = useCallback(async () => {
    const r = await bff<StaffInbox>("admin/inbox");
    setFailed(r.ok ? null : errorKey(r.status, r.data));
    if (r.ok) setInbox(r.data);             // a failed load is not an empty queue
  }, []);
  useEffect(() => { void load(); }, [load]);

  return (
    <section aria-labelledby="waiting-title" className="flex flex-col gap-3">
      <h2 id="waiting-title" className="text-lg font-semibold">{m("waitingTitle")}</h2>
      {failed && <LoadFailed lang={lang} error={failed} onRetry={() => void load()} testId="waiting-load-error" />}
      <div className="overflow-x-auto rounded-lg border border-[var(--pt-line)] bg-[var(--pt-surface)]">
        <table className="w-full text-sm" data-testid="waiting">
          <thead className="bg-[var(--pt-bg)] text-[var(--pt-muted)]">
            <tr>
              <th scope="col" className="px-4 py-2 text-start font-medium">{m("waitingQueue")}</th>
              <th scope="col" className="px-4 py-2 text-end font-medium">{m("waitingCount")}</th>
              <th scope="col" className="px-4 py-2 text-start font-medium">{m("waitingOldest")}</th>
              <th scope="col" className="px-4 py-2"><span className="sr-only">{m("waitingOpen")}</span></th>
            </tr>
          </thead>
          <tbody>
            {QUEUES.map((q) => {
              const row = inbox?.queues.find((x) => x.queue === q.name);
              return (
                <tr key={q.key} className="border-t border-[var(--pt-line)]" data-testid={`waiting-${q.key}`}>
                  <th scope="row" className="px-4 py-2 text-start font-semibold">{m(q.key)}</th>
                  <td className="px-4 py-2 text-end font-semibold" data-numeric>{row ? row.count : "…"}</td>
                  <td className="px-4 py-2 text-[var(--pt-muted)]">{row?.oldest_at ? when(row.oldest_at, lang) : "—"}</td>
                  <td className="px-4 py-2 text-end">
                    <Link href={q.href} aria-label={`${m("waitingOpen")}: ${m(q.key)}`}
                      className="inline-flex min-h-11 items-center rounded-md px-3 font-semibold text-[var(--pt-brand)] hover:bg-[var(--pt-brand-tint)]">
                      {m("waitingOpen")}
                    </Link>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
