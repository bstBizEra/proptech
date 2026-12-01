"use client";

import type { AssetClaim } from "@proptech/api-client";
import { t, type Lang, type MessageKey } from "@proptech/i18n";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { bff, errorKey, type ErrorKey } from "@/components/bff";
import { when } from "@/components/DocumentsPanel";
import { LoadFailed } from "@/components/LoadFailed";
import type { OrganizationReviewItem, PendingMandate } from "@/components/orgTypes";
import { AdminPage } from "@/components/staff/AdminPage";

// shortcut: counts come from the existing list endpoints, which stop at 200 rows (API audit BA-01); the queue summary
// endpoint of slice S3 replaces these four calls with true counts.
const CAP = 200;
type Queue<R> = { key: MessageKey; path: string; href: string; since: (row: R) => string };
const queue = <R,>(q: Queue<R>) => q as Queue<unknown>;
const QUEUES = [
  queue<PendingMandate>({ key: "queueMandates", path: "admin/mandates?status=CLAIMED", href: "/admin/verification", since: (r) => r.granted_at }),
  queue<OrganizationReviewItem>({ key: "queueOrganizations", path: "admin/organizations?level=BASIC", href: "/admin/verification", since: (r) => r.created_at }),
  queue<AssetClaim>({ key: "queueAssetClaims", path: "admin/asset-claims?status=CLAIMED", href: "/admin/assets", since: (r) => r.created_at }),
  queue<AssetClaim>({ key: "queueAssetRequests", path: "admin/asset-claims?status=REQUESTED", href: "/admin/assets", since: (r) => r.created_at }),
];

type Row = { count: number; oldest: string | null } | { failed: ErrorKey };

/** The administration dashboard (WP-0118, slice S2): what is waiting, and since when, one row per queue. */
export default function AdminDashboard() {
  return <AdminPage title="staffNavDashboard">{({ lang }) => <Waiting lang={lang} />}</AdminPage>;
}

function Waiting({ lang }: { lang: Lang }) {
  const m = (k: MessageKey) => t(lang, k);
  const [rows, setRows] = useState<(Row | null)[]>(QUEUES.map(() => null));
  const load = useCallback(async () => {
    setRows(await Promise.all(QUEUES.map(async (q): Promise<Row> => {
      const r = await bff<unknown[]>(q.path);
      if (!r.ok) return { failed: errorKey(r.status, r.data) };   // a failed load is not an empty queue
      const dates = r.data.map(q.since).sort();
      return { count: r.data.length, oldest: dates[0] ?? null };
    })));
  }, []);
  useEffect(() => { void load(); }, [load]);

  return (
    <section aria-labelledby="waiting-title" className="flex flex-col gap-3">
      <h2 id="waiting-title" className="text-lg font-semibold">{m("waitingTitle")}</h2>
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
            {QUEUES.map((q, i) => {
              const row = rows[i];
              return (
                <tr key={q.key} className="border-t border-[var(--pt-line)]" data-testid={`waiting-${q.key}`}>
                  <th scope="row" className="px-4 py-2 text-start font-semibold">{m(q.key)}</th>
                  {row && "failed" in row ? (
                    <td colSpan={2} className="px-4 py-2">
                      <LoadFailed lang={lang} error={row.failed} onRetry={() => void load()} testId={`waiting-load-error-${q.key}`} />
                    </td>
                  ) : (<>
                    <td className="px-4 py-2 text-end font-semibold" data-numeric>
                      {row ? `${row.count}${row.count >= CAP ? "+" : ""}` : "…"}
                    </td>
                    <td className="px-4 py-2 text-[var(--pt-muted)]">{row?.oldest ? when(row.oldest, lang) : "—"}</td>
                  </>)}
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
      <p className="text-xs text-[var(--pt-muted)]">{m("waitingCapped")}</p>
    </section>
  );
}
