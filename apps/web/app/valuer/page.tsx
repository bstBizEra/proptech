"use client";

import type { ReviewQueueItem as Case } from "@proptech/api-client";
import { t, type MessageKey } from "@proptech/i18n";
import { useEffect, useState } from "react";

import { bff, errorKey, type ErrorKey } from "@/components/bff";
import { when } from "@/components/DocumentsPanel";
import { Notice } from "@/components/Field";
import { LoadFailed } from "@/components/LoadFailed";
import { useLang } from "@/components/useLang";
import { isValuationOfficer, useMe } from "@/components/useMe";

// WP-0139: the officer's own move first, then open work, then what waits on someone else.
const STAGES = ["YOUR_DECISION", "NEEDS_PROPOSAL", "YOUR_PROPOSAL"] as const;

/** The valuation desk (WP-0030): cases that need a professional, and market price evidence. Valuation officers only. */
export default function ValuerPage() {
  const [lang] = useLang();
  const m = (k: MessageKey) => t(lang, k);
  const { me } = useMe();
  const isValuer = isValuationOfficer(me);
  const [reviews, setReviews] = useState<Case[] | null>(null);
  const [failed, setFailed] = useState<ErrorKey | null>(null);
  const loadReviews = async () => {
    const r = await bff<Case[]>("admin/valuations?outcome=REVIEW_REQUIRED");
    setFailed(r.ok ? null : errorKey(r.status, r.data));
    if (r.ok) setReviews(r.data);             // a failed load is not an empty queue
  };

  useEffect(() => {
    if (isValuer) void loadReviews();
  }, [isValuer]);

  if (me === undefined) return <main className="mx-auto max-w-5xl px-4 py-6">{m("loading")}</main>;
  if (!me) return <main className="mx-auto max-w-5xl px-4 py-6"><Notice kind="error">{m("signInRequired")}</Notice></main>;
  if (!isValuer) return <main className="mx-auto max-w-5xl px-4 py-6"><Notice kind="error" testId="valuer-only">{m("valuerOnly")}</Notice></main>;

  const card = "rounded-lg border border-[var(--pt-line)] bg-[var(--pt-surface)] p-4";
  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-5 px-4 py-6">
      <header>
        <h1 className="text-2xl font-semibold">{m("valuerTitle")}</h1>
        <p className="text-sm text-[var(--pt-muted)]">{m("valuerNote")}</p>
      </header>

      <section aria-labelledby="q-valuations" className="flex flex-col gap-3">
        {/* The market desk is in the staff sidebar (WP-0118), so the small link here is gone (critique UI-16). */}
        <h2 id="q-valuations" className="text-lg font-semibold">{m("queueValuationReview")} {reviews && `(${reviews.length})`}</h2>
        {failed && <LoadFailed lang={lang} error={failed} onRetry={() => void loadReviews()} testId="valuer-load-error" />}
        {reviews?.length === 0 && <p className="text-[var(--pt-muted)]">{m("queueEmpty")}</p>}
        <div className="flex flex-col gap-4" data-testid="queue-valuations">
          {STAGES.map((stage) => {
            const items = reviews?.filter((v) => (v.review_stage ?? "NEEDS_PROPOSAL") === stage) ?? [];
            return items.length > 0 && (
              <div key={stage} className="flex flex-col gap-2" data-testid={`stage-${stage}`}>
                <h3 className="font-semibold">{m(`stage_${stage}` as MessageKey)} ({items.length})</h3>
                <ul className="flex flex-col gap-2 text-sm">
                  {items.map((v) => (
                    <li key={v.id} className={card}>
                      <a className="font-semibold text-[var(--pt-brand)] underline" href={`/valuer/cases/${v.id}`}>{v.evaluation_no}</a>
                      {" "}· {v.party_name_lo} · {when(v.created_at, lang)} · {m(`review_${v.review_reason}` as MessageKey)}
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      </section>
    </main>
  );
}
