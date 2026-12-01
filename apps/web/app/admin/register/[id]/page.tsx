"use client";

import type { AssetRecord } from "@proptech/api-client";
import { displayName, t, type Lang, type MessageKey } from "@proptech/i18n";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import { bff, errorKey, type ErrorKey } from "@/components/bff";
import { when } from "@/components/DocumentsPanel";
import { Notice } from "@/components/Field";
import { LoadFailed } from "@/components/LoadFailed";
import { AdminPage } from "@/components/staff/AdminPage";

/** One asset's record for staff (WP-0122, slice S5): facts, deed field states and related parties. The API logs
 *  every read (ASSET_RECORD_VIEWED) because it names people; the page says so. Read-only. */
export default function AssetRecordPage() {
  return <AdminPage title="staffNavRegister">{({ lang }) => <Record lang={lang} />}</AdminPage>;
}

function Record({ lang }: { lang: Lang }) {
  const m = (k: MessageKey) => t(lang, k);
  const { id } = useParams<{ id: string }>();
  const [record, setRecord] = useState<AssetRecord | null>(null);
  const [failed, setFailed] = useState<ErrorKey | null>(null);
  const load = useCallback(async () => {
    const r = await bff<AssetRecord>(`admin/assets/${id}`);
    setFailed(r.ok ? null : errorKey(r.status, r.data));
    if (r.ok) setRecord(r.data);
  }, [id]);
  useEffect(() => { void load(); }, [load]);

  const back = <Link href="/admin/register" className="inline-flex min-h-11 items-center font-semibold text-[var(--pt-brand)]">← {m("recordBack")}</Link>;
  if (!record) return (<div className="flex flex-col gap-3">{back}
    {failed ? <LoadFailed lang={lang} error={failed} onRetry={() => void load()} testId="record-load-error" /> : <p>{m("loading")}</p>}</div>);
  const fact = (label: MessageKey, value: string | null | undefined) => (
    <div className="flex flex-col gap-0.5 border-b border-[var(--pt-line)] py-2 last:border-b-0">
      <dt className="text-sm text-[var(--pt-muted)]">{m(label)}</dt><dd className="font-semibold">{value || "—"}</dd>
    </div>
  );
  const status = (s: string) => m((s === "REQUESTED" ? "req_REQUESTED" : `claim_${s}`) as MessageKey);
  return (
    <div className="flex flex-col gap-4" data-testid={`record-${record.asset_code}`}>
      {back}
      <h2 className="text-lg font-semibold">{record.nickname ? `${record.nickname} · ${record.asset_code}` : record.asset_code}</h2>
      <p className="text-sm text-[var(--pt-muted)]">{m("recordAudited")}</p>
      {record.conflicted && <Notice kind="error" testId="record-conflicted">{m("recordConflicted")}</Notice>}
      <div className="grid gap-4 lg:grid-cols-2">
        <dl className="rounded-lg border border-[var(--pt-line)] bg-[var(--pt-surface)] px-4">
          {fact("assetType", m(`atype_${record.asset_type}` as MessageKey))}
          {fact("registerLifecycle", m(`life_${record.status}` as MessageKey))}
          {fact("registerPlace", [record.village_name_lo, displayName(record.district, lang).text, displayName(record.province, lang).text].filter(Boolean).join(", "))}
          {fact("ltdNumber", record.ltd_display)}
          {fact("registerTitleState", m(`ts_${record.title_verification}` as MessageKey))}
          {fact("registerCreated", when(record.created_at, lang))}
        </dl>
        <div className="flex flex-col gap-4">
          <section aria-labelledby="record-fields" className="flex flex-col gap-2">
            <h3 id="record-fields" className="font-semibold">{m("recordFields")}</h3>
            {Object.keys(record.title_fields).length === 0 ? <p className="text-sm text-[var(--pt-muted)]">—</p> : (
              <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 text-sm" data-testid="record-fields">
                {Object.entries(record.title_fields).map(([d, s]) => (<div key={d} className="contents">
                  <dt>{m(`dom_${d}` as MessageKey)}</dt><dd className="font-semibold">{m(`vs_${s}` as MessageKey)}</dd></div>))}
              </dl>
            )}
          </section>
          <section aria-labelledby="record-parties" className="flex flex-col gap-2">
            <h3 id="record-parties" className="font-semibold">{m("recordParties")}</h3>
            <ul className="flex flex-col gap-1 text-sm" data-testid="record-parties">
              {record.parties.map((p, i) => (
                <li key={i}>{p.party_name_lo ?? "—"} · {m(`arole_${p.role}` as MessageKey)} · {status(p.status)} · {when(p.created_at, lang)}</li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}
