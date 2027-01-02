"use client";

import { createReferenceApi, type AdminUnit, type ListingLead, type PriceObservation, type ZoneMarket, formatDate } from "@proptech/api-client";
import { displayName, t, type MessageKey } from "@proptech/i18n";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { ConfirmAction } from "@/components/ConfirmAction";
import { DateInput } from "@/components/DateInput";
import { bff, errorKey, type ErrorKey } from "@/components/bff";
import { DocumentsPanel, openDocument } from "@/components/DocumentsPanel";
import { Field, inputClass, Notice } from "@/components/Field";
import { LoadFailed } from "@/components/LoadFailed";
import { money } from "@/components/property/money";
import type { CaseDocument } from "@/components/orgTypes";
import { useLang } from "@/components/useLang";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { isValuationOfficer, useMe } from "@/components/useMe";

const SOURCES = ["APPRAISER_FIRM", "RECORDED_TRANSACTION", "PORTAL_LISTING", "SOCIAL_LISTING", "USER_REPORTED"] as const;
const BASES = ["APPRAISED", "TRANSACTION", "ASKING"] as const;
const LISTINGS = new Set(["PORTAL_LISTING", "SOCIAL_LISTING"]);
const SOCIAL = /(^|\.)(facebook|fb|tiktok|line|instagram|youtube)\.(com|me|watch)$/i;
const isLink = (v: string) => /^https?:\/\/\S+$/.test(v.trim());
/** Total ÷ area, to the cent; "" until both are positive numbers (WP-0138). */
const perSqm = (total: string, area: string) =>
  Number(total) > 0 && Number(area) > 0 ? (Math.round((Number(total) / Number(area)) * 100) / 100).toString() : "";
type Message = { kind: "error" | "ok"; key: MessageKey } | null;

/** The checker's side of one price: cite the maker's evidence, confirm redaction for listings, decide. */
function Decide({ obs, lang, onDone }: { obs: PriceObservation; lang: "lo" | "en"; onDone: (m: Message) => void }) {
  const m = (k: MessageKey) => t(lang, k);
  const [docs, setDocs] = useState<CaseDocument[]>([]);
  const [docsFailed, setDocsFailed] = useState<ErrorKey | null>(null);
  const [cited, setCited] = useState<string[]>([]);
  const [reason, setReason] = useState("");
  const [redacted, setRedacted] = useState(false);
  const loadDocs = useCallback(async () => {
    const r = await bff<CaseDocument[]>(`admin/documents?subject_type=PRICE_OBSERVATION&subject_id=${obs.id}`);
    setDocsFailed(r.ok ? null : errorKey(r.status, r.data));
    if (r.ok) setDocs(r.data);
  }, [obs.id]);
  useEffect(() => { void loadDocs(); }, [loadDocs]);
  const decide = async (decision: "VERIFY" | "REJECT") => {
    const r = await bff(`admin/price-observations/${obs.id}/decision`, { method: "POST",
      body: { decision, reason: reason.trim(), evidence_document_ids: cited, redaction_confirmed: redacted } });
    onDone(r.ok ? { kind: "ok", key: "decided" } : { kind: "error", key: errorKey(r.status, r.data) });
  };
  const listing = LISTINGS.has(obs.source_class);
  const unmet: MessageKey[] = [
    ...(reason.trim().length >= 3 ? [] : ["unmetReason" as const]),
    ...(cited.length > 0 ? [] : ["unmetCitedAny" as const]),
    ...(listing && !redacted ? ["errListingNotRedacted" as const] : []),
  ];
  return (
    <div className="mt-2 flex flex-col gap-2 border-t border-[var(--pt-line)] pt-2" data-testid={`decide-${obs.contributor}`}>
      <ul className="text-sm">
        {docsFailed && <li><LoadFailed lang={lang} error={docsFailed} onRetry={() => void loadDocs()} testId={`price-docs-load-error-${obs.contributor}`} /></li>}
        {!docsFailed && docs.length === 0 && <li className="text-[var(--pt-muted)]">{m("noDocuments")}</li>}
        {docs.map((d) => (
          <li key={d.id} className="flex items-center gap-2" data-testid={`case-doc-${d.original_filename}`}>
            <label className="flex items-center gap-2">
              <input type="checkbox" disabled={d.scan_status !== "CLEAN"} checked={cited.includes(d.id)}
                onChange={() => setCited((c) => (c.includes(d.id) ? c.filter((x) => x !== d.id) : [...c, d.id]))} />
              {d.original_filename} · {m(`scan_${d.scan_status}` as MessageKey)}
            </label>
            {d.scan_status === "CLEAN" && <button type="button" className="rounded-md border border-[var(--pt-line)] px-3 py-1.5"
              onClick={() => void openDocument(d.id).then((err) => { if (err) onDone({ kind: "error", key: err }); })}>{m("view")}</button>}
          </li>
        ))}
      </ul>
      {listing && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={redacted} onChange={(e) => setRedacted(e.target.checked)} data-testid="redaction" />
          {m("redactionConfirmed")}
        </label>
      )}
      <Field id={`why-${obs.id}`} label={`${m("decisionReason")} *`}>
        <input id={`why-${obs.id}`} className={inputClass} value={reason} maxLength={1000} onChange={(e) => setReason(e.target.value)} />
      </Field>
      <div className="flex gap-2">
        <button type="button" disabled={reason.trim().length < 3 || cited.length === 0 || (listing && !redacted)}
          onClick={() => void decide("VERIFY")}
          className="rounded-md bg-[var(--pt-brand)] px-3 py-1.5 font-semibold text-[var(--pt-brand-ink)] disabled:opacity-40">{m("verify")}</button>
        <ConfirmAction label={m("rejectDecision")} disabled={reason.trim().length < 3} lang={lang} onConfirm={() => void decide("REJECT")}
          className="rounded-md border border-[var(--pt-line)] px-3 py-1.5 disabled:opacity-40" />
      </div>
      {unmet.length > 0 && (
        <ul className="list-disc ps-5 text-sm text-[var(--pt-muted)]" data-testid={`unmet-${obs.contributor}`}>
          {unmet.map((k) => <li key={k}>{m(k)}</li>)}
        </ul>
      )}
    </div>
  );
}

const LAST_AREA = "bprop.market.area";
/** A price someone else recorded that is still undecided: this valuer may be its checker. */
const waiting = (o: PriceObservation) => o.verification === "UNVERIFIED" && !o.created_by_me;

/** Market price evidence (FR-MKT-01..05): record, attach evidence, decide (maker ≠ checker), see the zone price. */
export default function MarketPage() {
  const [lang] = useLang();
  const m = (k: MessageKey) => t(lang, k);
  const { me } = useMe();
  const isValuer = isValuationOfficer(me);
  const ref = useMemo(() => createReferenceApi(typeof window === "undefined" ? "" : window.location.origin), []);
  const [provinces, setProvinces] = useState<AdminUnit[]>([]);
  const [districts, setDistricts] = useState<AdminUnit[]>([]);
  const [villages, setVillages] = useState<AdminUnit[]>([]);
  const [province, setProvince] = useState("");
  const [district, setDistrict] = useState("");
  const [village, setVillage] = useState("");
  const [form, setForm] = useState({ source_class: "APPRAISER_FIRM", price_basis: "APPRAISED", unit_price: "", currency: "LAK",
    observed_on: "", contributor: "", source_reference: "" });
  const [total, setTotal] = useState({ price: "", area: "" });
  const [list, setList] = useState<PriceObservation[]>([]);
  const [zone, setZone] = useState<ZoneMarket | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [message, setMessage] = useState<Message>(null);
  const [failed, setFailed] = useState<ErrorKey | null>(null);

  // WP-0149: "Add to market survey" on a valuation opens this page with ?valuation=<id>; the asset's post fills the form,
  // and the place is chosen once each list has loaded. The valuer still records the price and another one decides it.
  const lead = useRef<ListingLead | null>(null);
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("valuation");
    if (!isValuer || !id) return;
    void bff<ListingLead>(`admin/valuations/${id}/listing`).then((r) => {
      if (!r.ok) { setMessage({ kind: "error", key: errorKey(r.status, r.data) }); return; }
      const l = r.data;
      if (!l.source_url) { setMessage({ kind: "error", key: "noPostLink" }); return; }
      lead.current = l;
      const host = new URL(l.source_url).hostname;
      const t = { price: l.asking_price ? String(Number(l.asking_price)) : "", area: l.deed_area_sqm ? String(Number(l.deed_area_sqm)) : "" };
      setTotal(t);
      setForm((f) => ({ ...f, source_class: SOCIAL.test(host) ? "SOCIAL_LISTING" : "PORTAL_LISTING", price_basis: "ASKING",
        currency: l.asking_currency, observed_on: new Date().toLocaleDateString("sv"), source_reference: l.source_url!,
        unit_price: perSqm(t.price, t.area) || "" }));
      setProvince(l.province_id);
    });
  }, [isValuer]);
  useEffect(() => { if (isValuer) void ref.provinces().then(setProvinces); }, [isValuer, ref]);
  // WP-0153: the page opens on the area the valuer last worked in, unless a valuation's post chose one.
  const last = useRef<{ province: string; district: string } | null>(null);
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("valuation")) return;
    try { last.current = JSON.parse(localStorage.getItem(LAST_AREA) ?? "null"); } catch { last.current = null; }
    if (last.current?.province) setProvince(last.current.province);
  }, []);
  useEffect(() => { if (province && district) localStorage.setItem(LAST_AREA, JSON.stringify({ province, district })); }, [province, district]);
  useEffect(() => { setDistricts([]); setDistrict(""); if (province) void ref.districts(province).then((ds) => {
    setDistricts(ds);
    const want = lead.current?.province_id === province ? lead.current.district_id
      : last.current?.province === province ? last.current.district : "";
    last.current = null;
    if (want && ds.some((d) => d.id === want)) setDistrict(want); }); }, [province, ref]);
  useEffect(() => {
    setVillages([]); setVillage("");
    const done = () => { if (lead.current?.district_id === district) { setVillage(lead.current.village_id ?? ""); lead.current = null; } };
    if (district) void ref.villages(district).then(setVillages).catch(() => setVillages([])).finally(done);
  }, [district, ref]);
  const load = useCallback(async () => {
    // WP-0153: with no area chosen, every area's prices (newest first), so the valuer sees what waits for a decision.
    const [l, z] = await Promise.all([bff<PriceObservation[]>(`admin/price-observations${district ? `?district_id=${district}` : ""}`),
      district ? bff<ZoneMarket>(`admin/market/zone?district_id=${district}${village ? `&village_id=${village}` : ""}&currency=${form.currency}`)
        : Promise.resolve(null)]);
    if (!z) setZone(null);
    const bad = !l.ok ? l : z && !z.ok ? z : null;
    setFailed(bad ? errorKey(bad.status, bad.data) : null);   // a failed load is not "no prices"
    if (l.ok) setList(district ? l.data : [...l.data.filter(waiting), ...l.data.filter((o) => !waiting(o))].slice(0, 20));
    if (z?.ok) setZone(z.data);
  }, [district, village, form.currency]);
  useEffect(() => { void load(); }, [load]);

  const record = async () => {
    setMessage(null);
    const r = await bff("admin/price-observations", { method: "POST", body: { ...form, district_id: district, village_id: village || null } });
    if (r.ok) {
      setMessage({ kind: "ok", key: LISTINGS.has(form.source_class) ? "savedAttachShot" : "saved" });
      setForm({ ...form, unit_price: "", contributor: "", source_reference: "" }); setTotal({ price: "", area: "" });
      await load();
      // The maker attaches the evidence on the new price's card: take them there (WP-0138).
      document.getElementById(`price-${(r.data as { id: string }).id}`)?.scrollIntoView({ block: "center" });
    }
    else setMessage({ kind: "error", key: errorKey(r.status, r.data) });
  };

  if (me === undefined) return <main className="mx-auto max-w-5xl px-4 py-6">{m("loading")}</main>;
  if (!isValuer) return <main className="mx-auto max-w-5xl px-4 py-6"><Notice kind="error" testId="admin-only">{m("valuerOnly")}</Notice></main>;
  const card = "flex flex-col gap-3 rounded-lg border border-[var(--pt-line)] bg-[var(--pt-surface)] p-4";
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value });
  const listing = LISTINGS.has(form.source_class);
  const badLink = listing && form.source_reference.trim() !== "" && !isLink(form.source_reference);
  const setTotalField = (k: "price" | "area") => (e: { target: { value: string } }) => {
    const next = { ...total, [k]: e.target.value };
    setTotal(next);
    const u = perSqm(next.price, next.area);
    if (u) setForm((f) => ({ ...f, unit_price: u }));
  };
  const name = (u: AdminUnit) => displayName(u, lang).text;

  return (
    <WorkspaceShell lang={lang} title={m("queueMarket")} subtitle={m("lim_PROPOSED_METHOD_PARAMETERS")}
      crumbs={[{ label: m("staffNav") }, { label: m("queueMarket") }]}>
      {message && <div className="sticky top-2 z-10"><Notice kind={message.kind} testId="market-message">{m(message.key)}</Notice></div>}

      <section className={card}>
        <div className="grid gap-3 md:grid-cols-3">
          <Field id="mk-province" label={m("province")}>
            <select id="mk-province" className={inputClass} value={province} onChange={(e) => setProvince(e.target.value)}>
              <option value="">—</option>{provinces.map((p) => <option key={p.id} value={p.id}>{name(p)}</option>)}
            </select>
          </Field>
          <Field id="mk-district" label={m("district")}>
            <select id="mk-district" className={inputClass} value={district} onChange={(e) => setDistrict(e.target.value)} disabled={!province}>
              <option value="">—</option>{districts.map((d) => <option key={d.id} value={d.id}>{name(d)}</option>)}
            </select>
          </Field>
          <Field id="mk-village" label={m("village")}>
            <select id="mk-village" className={inputClass} value={village} onChange={(e) => setVillage(e.target.value)} disabled={!district}>
              <option value="">{m("allDistrict")}</option>{villages.map((v) => <option key={v.id} value={v.id}>{name(v)}</option>)}
            </select>
          </Field>
        </div>
        {zone && (
          <p className="rounded-md bg-[var(--pt-ok-bg)] p-2 text-sm" data-testid="zone-now">
            {m("zoneNow")}: <strong>{money(zone.reference_unit_price, zone.currency)}</strong>
            {zone.range_low && ` (${money(zone.range_low, zone.currency)} – ${money(zone.range_high, zone.currency)})`} ·{" "}
            {m(`conf_${zone.confidence}` as MessageKey)} · {zone.eligible_count} {m("evidenceCount")} · {zone.excluded.length} {m("excludedLabel")}
          </p>
        )}
      </section>

      {district && (
        <form className={card} onSubmit={(e) => { e.preventDefault(); void record(); }} data-testid="record-price">
          <h2 className="font-semibold">{m("recordPrice")}</h2>
          <div className="grid gap-3 md:grid-cols-3">
            <Field id="mk-source" label={m("sourceClass")}>
              <select id="mk-source" className={inputClass} value={form.source_class}
                onChange={(e) => setForm({ ...form, source_class: e.target.value,
                  ...(LISTINGS.has(e.target.value) ? { price_basis: "ASKING" } : {}) })}>
                {SOURCES.map((x) => <option key={x} value={x}>{m(`src_${x}` as MessageKey)}</option>)}
              </select>
            </Field>
            <Field id="mk-basis" label={m("priceBasis")}>
              <select id="mk-basis" className={inputClass} value={form.price_basis} onChange={set("price_basis")}>
                {BASES.map((x) => <option key={x} value={x}>{m(`basis_${x}` as MessageKey)}</option>)}
              </select>
            </Field>
            <Field id="mk-total" label={m("totalPrice")}>
              <input id="mk-total" className={inputClass} inputMode="decimal" value={total.price} onChange={setTotalField("price")} />
            </Field>
            <Field id="mk-area" label={m("plotAreaSqm")}>
              <input id="mk-area" className={inputClass} inputMode="decimal" value={total.area} onChange={setTotalField("area")} />
            </Field>
            <Field id="mk-price" label={`${m("unitPrice")} *`}>
              <input id="mk-price" className={inputClass} inputMode="decimal" value={form.unit_price} onChange={set("unit_price")}
                aria-describedby={perSqm(total.price, total.area) ? "mk-price-from" : undefined} />
              {perSqm(total.price, total.area) && <span id="mk-price-from" className="text-xs text-[var(--pt-muted)]">{m("unitPriceFromTotal")}</span>}
            </Field>
            <Field id="mk-currency" label={m("currencyLabel")}>
              <select id="mk-currency" className={inputClass} value={form.currency} onChange={set("currency")}>
                {["LAK", "USD", "THB"].map((c) => <option key={c}>{c}</option>)}
              </select>
            </Field>
            <Field id="mk-date" label={`${m("observedOn")} *`}>
              <DateInput id="mk-date" value={form.observed_on} required invalidText={m("dateInvalid")} onChange={(iso) => set("observed_on")({ target: { value: iso } })} />
            </Field>
            <Field id="mk-contrib" label={`${m("contributor")} *`}>
              <input id="mk-contrib" className={inputClass} value={form.contributor} onChange={set("contributor")} />
            </Field>
          </div>
          <Field id="mk-ref" label={`${m(listing ? "postLink" : "sourceReference")} *`}>
            <input id="mk-ref" className={inputClass} type={listing ? "url" : "text"} placeholder={listing ? "https://" : undefined}
              value={form.source_reference} onChange={set("source_reference")} aria-invalid={badLink}
              aria-describedby={badLink ? "mk-ref-err" : undefined} />
            {badLink && <span id="mk-ref-err" className="text-sm text-[var(--pt-danger,inherit)]" data-testid="post-link-error">{m("errPostLink")}</span>}
          </Field>
          <button type="submit" disabled={!(Number(form.unit_price) > 0 && form.observed_on && form.contributor.trim().length >= 2
            && form.source_reference.trim().length >= 3 && !badLink)}
            className="self-start rounded-md bg-[var(--pt-brand)] px-3 py-2 font-semibold text-[var(--pt-brand-ink)] disabled:opacity-40">{m("recordPrice")}</button>
        </form>
      )}

      {!district && (
        <div data-testid="all-areas">
          <h2 className="font-semibold">{m("marketAllAreas")}
            {list.some(waiting) && <span className="text-sm font-normal text-[var(--pt-muted)]" data-numeric> · {list.filter(waiting).length} {m("marketWaiting")}</span>}</h2>
          <p className="text-sm text-[var(--pt-muted)]">{m("marketChooseArea")}</p>
        </div>
      )}
      {failed && <LoadFailed lang={lang} error={failed} onRetry={() => void load()} testId="market-load-error" />}
      {!failed && list.length === 0 && <p className="text-sm text-[var(--pt-muted)]" data-testid="no-prices">{m("noPrices")}</p>}
      <ul className="flex flex-col gap-3" data-testid="price-list">
        {list.map((o) => (
          <li key={o.id} id={`price-${o.id}`} className={card} data-testid={`price-${o.contributor}`}>
            <div className="flex flex-wrap items-start justify-between gap-2 text-sm">
              <div>
                <p className="font-semibold">{money(o.unit_price, o.currency)} / m² · {o.zone_name_lo}</p>
                <p>{m(`src_${o.source_class}` as MessageKey)} · {m(`basis_${o.price_basis}` as MessageKey)} · {formatDate(o.observed_on)} · {o.from_user ? m("priceFromUser") : o.contributor}</p>
                <p className="break-all text-[var(--pt-muted)]">{isLink(o.source_reference)
                  ? <a className="underline" href={o.source_reference.trim()} target="_blank" rel="noopener noreferrer nofollow"
                      data-testid="price-source-link">{m("sourceOpen")} ↗</a>
                  : o.source_reference}</p>
                <p><strong data-testid="price-status">{m(`pv_${o.verification}` as MessageKey)}</strong>
                  {o.decision_reason && ` · ${o.decision_reason}`}</p>
              </div>
              {o.verification === "UNVERIFIED" && !o.created_by_me && (
                <button type="button" className="rounded-md border border-[var(--pt-line)] px-3 py-1.5"
                  onClick={() => setOpen(open === o.id ? null : o.id)}>{m("review")}</button>
              )}
            </div>
            {o.verification === "UNVERIFIED" && o.created_by_me && (<>
              <p className="text-xs text-[var(--pt-muted)]" data-testid="maker-note">{m("recordedByYou")}</p>
              <DocumentsPanel subjectType="PRICE_OBSERVATION" subjectId={o.id} lang={lang} testId={`price-docs-${o.contributor}`}
                types={["MARKET_EVIDENCE", "OTHER"]} title="documents" hint="errPriceNeedsDocument" />
            </>)}
            {open === o.id && <Decide obs={o} lang={lang} onDone={(msg) => { setMessage(msg); if (msg?.kind === "ok") { setOpen(null); void load(); } }} />}
          </li>
        ))}
      </ul>
    </WorkspaceShell>
  );
}
