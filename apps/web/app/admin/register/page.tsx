"use client";

import { createReferenceApi, type AdminUnit, type RegisterPage, type RegisterRow } from "@proptech/api-client";
import { displayName, t, type Lang, type MessageKey } from "@proptech/i18n";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";

import { bff, errorKey, type ErrorKey } from "@/components/bff";
import { when } from "@/components/DocumentsPanel";
import { inputClass } from "@/components/Field";
import { LoadFailed } from "@/components/LoadFailed";
import { AdminPage } from "@/components/staff/AdminPage";

const FILTERS = ["province_id", "district_id", "asset_type", "status", "title_verification", "sort"] as const;
const TYPES = ["LAND", "LAND_AND_BUILDING", "CONDO"];
const LIFE = ["ACTIVE", "ARCHIVED"];
const TITLE = ["NONE", "PENDING", "REVIEW_REQUIRED", "VERIFIED", "REJECTED"];
const SORTS: [string, MessageKey][] = [["-created_at", "sort_newest"], ["created_at", "sort_oldest"], ["asset_code", "sort_code"]];

/** The staff asset register (WP-0122, slice S5): every asset, filtered and sorted on the server, paged by cursor.
 *  Filters live in the URL, so a filtered view can be bookmarked and Back returns to it. */
export default function RegisterPageRoute() {
  return (
    <AdminPage title="staffNavRegister">
      {({ lang }) => <Suspense fallback={<p>{t(lang, "loading")}</p>}><Register lang={lang} /></Suspense>}
    </AdminPage>
  );
}

function Register({ lang }: { lang: Lang }) {
  const m = (k: MessageKey) => t(lang, k);
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const ref = useMemo(() => createReferenceApi(typeof window === "undefined" ? "" : window.location.origin), []);
  const [provinces, setProvinces] = useState<AdminUnit[]>([]);
  const [districts, setDistricts] = useState<AdminUnit[]>([]);
  const [rows, setRows] = useState<RegisterRow[] | null>(null);
  const [next, setNext] = useState<string | null>(null);
  const [failed, setFailed] = useState<ErrorKey | null>(null);
  const query = useMemo(() => {
    const q = new URLSearchParams();
    for (const f of FILTERS) { const v = params.get(f); if (v) q.set(f, v); }
    return q;
  }, [params]);
  const province = query.get("province_id") ?? "";

  const load = useCallback(async (cursor: string | null) => {
    const q = new URLSearchParams(query);
    if (cursor) q.set("cursor", cursor);
    const r = await bff<RegisterPage>(`admin/assets?${q}`);
    setFailed(r.ok ? null : errorKey(r.status, r.data));
    if (!r.ok) return;                                    // a failed load is not an empty register
    setRows((old) => (cursor && old ? [...old, ...r.data.items] : r.data.items));
    setNext(r.data.next_cursor);
  }, [query]);
  useEffect(() => { setRows(null); void load(null); }, [load]);
  useEffect(() => { void ref.provinces().then(setProvinces).catch(() => setProvinces([])); }, [ref]);
  useEffect(() => {
    setDistricts([]);
    if (province) void ref.districts(province).then(setDistricts).catch(() => setDistricts([]));
  }, [province, ref]);

  const set = (key: (typeof FILTERS)[number], value: string) => {
    const q = new URLSearchParams(query);
    if (value) q.set(key, value); else q.delete(key);
    if (key === "province_id") q.delete("district_id");
    router.replace(`${pathname}${q.size ? `?${q}` : ""}`);
  };
  const select = (key: (typeof FILTERS)[number], label: MessageKey, options: [string, string][], all = true) => (
    <label className="flex min-w-0 flex-col gap-1 text-sm font-medium">
      {m(label)}
      <select className={inputClass} value={query.get(key) ?? (all ? "" : options[0][0])} data-testid={`filter-${key}`}
        onChange={(e) => set(key, e.target.value)}>
        {all && <option value="">{m("registerAll")}</option>}
        {options.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
      </select>
    </label>
  );
  const unit = (u: AdminUnit) => displayName(u, lang).text;
  const place = (r: RegisterRow) => `${displayName(r.district, lang).text}, ${displayName(r.province, lang).text}`;

  return (
    <section className="flex flex-col gap-4" aria-label={m("staffNavRegister")}>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {select("province_id", "province", provinces.map((p) => [p.id, unit(p)]))}
        {select("district_id", "district", districts.map((d) => [d.id, unit(d)]))}
        {select("asset_type", "assetType", TYPES.map((v) => [v, m(`atype_${v}` as MessageKey)]))}
        {select("status", "registerLifecycle", LIFE.map((v) => [v, m(`life_${v}` as MessageKey)]))}
        {select("title_verification", "registerTitleState", TITLE.map((v) => [v, m(`ts_${v}` as MessageKey)]))}
        {select("sort", "registerSort", SORTS.map(([v, k]) => [v, m(k)]), false)}
      </div>
      {query.size > 0 && (
        <button type="button" className="self-start rounded-md border border-[var(--pt-line)] px-3 py-1.5 font-medium"
          onClick={() => router.replace(pathname)} data-testid="register-clear">{m("registerClear")}</button>
      )}
      {failed && <LoadFailed lang={lang} error={failed} onRetry={() => void load(null)} testId="register-load-error" />}
      {rows?.length === 0 && <p className="text-[var(--pt-muted)]" data-testid="register-empty">{m("registerEmpty")}</p>}
      {rows && rows.length > 0 && (
        <div className="rounded-lg border border-[var(--pt-line)] bg-[var(--pt-surface)] md:overflow-x-auto">
          {/* Below 768 px each row stacks into a labelled block instead of scrolling sideways. */}
          <table className="w-full text-sm" data-testid="register">
            <thead className="bg-[var(--pt-bg)] text-[var(--pt-muted)] max-md:sr-only">
              <tr>
                {(["registerColAsset", "registerPlace", "assetType", "registerLifecycle", "registerTitleState", "registerCreated"] as const).map((k) => (
                  <th key={k} scope="col" className="px-4 py-2 text-start font-medium">{m(k)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-t border-[var(--pt-line)] first:border-t-0 max-md:grid max-md:gap-1 max-md:px-4 max-md:py-3"
                  data-testid={`register-${r.asset_code}`}>
                  <th scope="row" className="px-4 py-2 text-start max-md:p-0">
                    <Link href={`/admin/register/${r.id}`} className="inline-flex min-h-11 items-center font-semibold text-[var(--pt-brand)] underline-offset-4 hover:underline">
                      {r.asset_code}
                    </Link>
                  </th>
                  <td className="px-4 py-2 max-md:p-0">{place(r)}</td>
                  <td className="px-4 py-2 max-md:p-0">{m(`atype_${r.asset_type}` as MessageKey)}</td>
                  <td className="px-4 py-2 max-md:p-0">{m(`life_${r.status}` as MessageKey)}</td>
                  <td className="px-4 py-2 max-md:p-0">
                    <span className={`rounded px-2 py-0.5 text-xs font-semibold ${r.title_verification === "VERIFIED" ? "bg-[var(--pt-ok-bg)] text-[var(--pt-green-ink)]"
                      : r.title_verification === "NONE" ? "text-[var(--pt-muted)]" : "bg-[var(--pt-warn-bg)]"}`}>
                      {m(`ts_${r.title_verification}` as MessageKey)}
                    </span>
                  </td>
                  <td className="px-4 py-2 text-[var(--pt-muted)] max-md:p-0">{when(r.created_at, lang)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {next && (
        <button type="button" className="self-start rounded-md border border-[var(--pt-line)] px-3 py-1.5 font-medium"
          onClick={() => void load(next)} data-testid="register-more">{m("registerMore")}</button>
      )}
    </section>
  );
}
