"use client";

import { formatDate, money, type AdminUnit, type PriceContribution } from "@proptech/api-client";
import { displayName, t, type Lang, type MessageKey } from "@proptech/i18n";
import { useCallback, useEffect, useState } from "react";

import { bff, errorKey, type ErrorKey } from "./bff";
import { DateInput } from "./DateInput";
import { DocumentsPanel } from "./DocumentsPanel";
import { Field, inputClass, Notice } from "./Field";
import { LoadFailed } from "./LoadFailed";
import { UnitSelect } from "./LocationPicker";
import { useUnits } from "./Posts";
import { usePrefillAsset } from "./usePrefill";
import { primaryAction, StatusChip } from "./WorkspaceShell";

const EMPTY = { price_basis: "TRANSACTION", unit_price: "", currency: "LAK", observed_on: "", note: "" };

/** Prices a person knows (WP-0160): they wait for a valuer, and a document makes that possible. */
export function PriceContributions({ lang, provinces }: { lang: Lang; provinces: AdminUnit[] }) {
  const m = (k: MessageKey) => t(lang, k);
  const [list, setList] = useState<PriceContribution[] | null>(null);
  const [failed, setFailed] = useState<ErrorKey | null>(null);
  const [message, setMessage] = useState<{ kind: "error" | "ok"; key: MessageKey } | null>(null);
  const [form, setForm] = useState(EMPTY);
  const [province, setProvince] = useState<AdminUnit | null>(null);
  const [district, setDistrict] = useState<AdminUnit | null>(null);
  const [sending, setSending] = useState(false);
  const { districts } = useUnits(province?.id);

  const load = useCallback(async () => {
    const r = await bff<PriceContribution[]>("my/price-contributions");
    setFailed(r.ok ? null : errorKey(r.status, r.data));
    if (r.ok) setList(r.data);
  }, []);
  useEffect(() => { void load(); }, [load]);
  // WP-0166: opened from a property, the place comes from it, and for bare land its asking price per m²: a house's price is not a land price.
  const asset = usePrefillAsset();
  const [filled, setFilled] = useState(false);
  useEffect(() => {
    if (!asset) return;
    setProvince(asset.province); setDistrict(asset.district); setFilled(true);
    const area = Number(asset.deed_area_sqm);
    if (asset.asset_type === "LAND" && asset.asking_price && area > 0) setForm((f) => ({ ...f, price_basis: "ASKING", currency: asset.asking_currency ?? "LAK",
      unit_price: String(Number((Number(asset.asking_price) / area).toFixed(2))) }));
    document.getElementById("price-form")?.scrollIntoView();
  }, [asset]);

  const send = async () => {
    if (!district) return;
    setMessage(null); setSending(true);
    const r = await bff("my/price-contributions", { method: "POST",
      body: { ...form, unit_price: form.unit_price.replace(/[\s,]/g, ""), note: form.note.trim(), district_id: district.id } });
    setSending(false);
    if (!r.ok) { setMessage({ kind: "error", key: r.status === 429 ? "priceTooMany" : errorKey(r.status, r.data) }); return; }
    setForm(EMPTY); setFilled(false); setMessage({ kind: "ok", key: "priceSent" });
    await load();
  };
  const field = (k: keyof typeof EMPTY) => ({ id: `pc-${k}`, className: inputClass, value: form[k],
    onChange: (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value })) });
  const card = "flex flex-col gap-3 rounded-lg border border-[var(--pt-line)] bg-[var(--pt-surface)] p-4";

  return (
    <>
      <form id="price-form" className={card} data-testid="price-form" onSubmit={(e) => { e.preventDefault(); void send(); }}>
        <h2 className="text-lg font-semibold">{m("priceAdd")}</h2>
        <p className="text-sm text-[var(--pt-muted)]">{m("priceAddHint")}</p>
        {asset && filled && <p className="text-sm text-[var(--pt-muted)]" data-testid="filled-from">{m("filledFrom")} {asset.nickname || asset.asset_code}</p>}
        {message && <Notice kind={message.kind} testId="price-message">{m(message.key)}</Notice>}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <UnitSelect id="pc-province" label={`${m("province")} *`} units={provinces} value={province} lang={lang} placeholder={m("choose")}
            onChange={(u) => { setProvince(u); setDistrict(null); }} />
          <UnitSelect id="pc-district" label={`${m("district")} *`} units={districts} value={district} lang={lang} placeholder={m("choose")}
            disabled={!province} onChange={setDistrict} />
          <Field id="pc-price_basis" label={m("priceBasis")}>
            <select {...field("price_basis")}>{["TRANSACTION", "ASKING"].map((v) => <option key={v} value={v}>{m(`basis_${v}` as MessageKey)}</option>)}</select>
          </Field>
          <Field id="pc-unit_price" label={`${m("unitPrice")} *`}><input {...field("unit_price")} required inputMode="decimal" /></Field>
          <Field id="pc-currency" label={m("currencyLabel")}>
            <select {...field("currency")}>{["LAK", "USD", "THB"].map((v) => <option key={v}>{v}</option>)}</select>
          </Field>
          <Field id="pc-observed_on" label={`${m("observedOn")} *`}>
            <DateInput id="pc-observed_on" value={form.observed_on} required invalidText={m("dateInvalid")} onChange={(iso) => setForm((f) => ({ ...f, observed_on: iso }))} />
          </Field>
        </div>
        <Field id="pc-note" label={`${m("priceNote")} *`} hint={m("priceNoteHint")}><input {...field("note")} required minLength={3} maxLength={500} /></Field>
        <div><button type="submit" disabled={sending || !district || !form.observed_on} className={primaryAction}>{m("priceSend")}</button></div>
      </form>

      <section className="flex flex-col gap-3" aria-labelledby="pc-mine">
        <h2 id="pc-mine" className="text-lg font-semibold">{m("priceMine")}</h2>
        {failed && <LoadFailed lang={lang} error={failed} onRetry={() => void load()} testId="my-prices-load-error" />}
        {list?.length === 0 && <p className="text-sm text-[var(--pt-muted)]">{m("priceMineNone")}</p>}
        <ul className="flex flex-col gap-3" data-testid="my-prices">
          {list?.map((p) => (
            <li key={p.id} className={card} data-testid="my-price">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-semibold tabular-nums">{money(p.unit_price, p.currency)} / m²</p>
                <StatusChip tone={p.verification === "VERIFIED" ? "ok" : "muted"} testId="my-price-status">{m(`pv_${p.verification}` as MessageKey)}</StatusChip>
              </div>
              <p className="break-words text-sm text-[var(--pt-muted)]">{displayName(p.district, lang).text} · {m(`basis_${p.price_basis}` as MessageKey)} · {formatDate(p.observed_on)} · {p.note}</p>
              {p.verification === "UNVERIFIED" && <DocumentsPanel subjectType="PRICE_OBSERVATION" subjectId={p.id} lang={lang}
                testId={`my-price-docs-${p.id}`} types={["MARKET_EVIDENCE", "OTHER"]} title="documents" hint="priceDocsHint" />}
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
