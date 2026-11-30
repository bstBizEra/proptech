"use client";

import { applyDeedSuggestions, submitKeys, type AssetDetail, type ConfirmedLocation, type DeedOcrResult } from "@proptech/api-client";
import { t, type MessageKey } from "@proptech/i18n";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { bff, bffUpload, errorKey } from "@/components/bff";
import { DeedForm, deedReady, emptyDeed, toPayload } from "@/components/property/DeedForm";
import { DeedScan } from "@/components/property/DeedScan";
import { Field, inputClass, Notice } from "@/components/Field";
import { LocationPicker } from "@/components/LocationPicker";
import { emptySource, SourceFields, sourcePayload, sourceUrlValid } from "@/components/property/SourceFields";
import { useHolders } from "@/components/property/useHolders";
import { useLang } from "@/components/useLang";

const ROLES = ["OWNER", "CO_OWNER", "SPOUSE", "AUTHORIZED_REPRESENTATIVE", "BENEFICIAL_OWNER", "BORROWER",
  "VALUATION_REQUESTER", "PROPERTY_MANAGER"] as const;
const TYPES = ["LAND", "LAND_AND_BUILDING", "CONDO"] as const;

/** Register an asset (FR-AST-02): who and what → where (location picker) → deed Sections 01–08. */
export default function NewAssetPage() {
  const [lang] = useLang();
  const m = (k: MessageKey) => t(lang, k);
  const router = useRouter();
  const holders = useHolders(m("myself"));
  const [holder, setHolder] = useState("");
  const [role, setRole] = useState<string>("OWNER");
  const [assetType, setAssetType] = useState<string>("LAND");
  const [nickname, setNickname] = useState("");
  const [source, setSource] = useState(emptySource);
  const [location, setLocation] = useState<ConfirmedLocation | null>(null);
  const [withDeed, setWithDeed] = useState(true);
  const [deed, setDeed] = useState(emptyDeed);
  // WP-0051: the deed file read by Lao OCR; fields it filled stay marked until the person edits them.
  const [deedFile, setDeedFile] = useState<File | null>(null);
  const [suggested, setSuggested] = useState<Record<string, "HIGH" | "LOW">>({});
  const applyScan = (scan: DeedOcrResult) => {
    const { draft, filled } = applyDeedSuggestions(deed, scan);
    setDeed(draft);
    setSuggested(Object.fromEntries(filled.map((k) => [k, k.startsWith("people.") ? "HIGH" : scan.fields[k]?.confidence ?? "HIGH"])));
  };
  const editDeed = (next: typeof deed) => {
    // A field the person changes is theirs now: drop its scan mark.
    setSuggested((marks) => Object.fromEntries(Object.entries(marks).filter(([k]) => {
      if (k.startsWith("people.")) { const i = Number(k.slice(7)); return next.people[i]?.name_lo === deed.people[i]?.name_lo; }
      return next[k as keyof typeof next] === deed[k as keyof typeof deed];
    })));
    setDeed(next);
  };
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);
  const keys = useRef(submitKeys()).current;   // WP-0100: trying again after an error cannot register the asset twice

  useEffect(() => {
    if (holders?.length === 0) setError("errNeedProfile");
    else if (holders && !holder) setHolder(holders[0]!.id);
  }, [holders, holder]);

  const ready = !!holder && !!location && (!withDeed || deedReady(deed)) && sourceUrlValid(source);
  const submit = async () => {
    if (!location) return;
    setBusy(true); setError(null);
    const body = {
      holder_party_id: holder, my_role: role, asset_type: assetType, nickname: nickname.trim() || null,
      location: { province_id: location.province_id, district_id: location.district_id, village_id: location.village_id,
        village_missing_reason: location.village_missing_reason, point: location.point, point_source: location.point_source },
      title: withDeed ? toPayload(deed) : null, ...sourcePayload(source),
    };
    const r = await bff<AssetDetail>("assets", { method: "POST", body, headers: { "Idempotency-Key": keys.keyFor(body) } });
    if (!r.ok) { setBusy(false); setError(errorKey(r.status, r.data)); return; }
    keys.succeeded();
    // Attach the scanned deed file to the new deed (same checks as any document upload). A failure here
    // does not undo the registration: the asset page lets the person attach it again.
    if (withDeed && deedFile && r.data.title) {
      await bffUpload(`documents?subject_type=TITLE&subject_id=${r.data.title.id}&document_type=LAND_TITLE_DEED`
        + `&filename=${encodeURIComponent(deedFile.name)}`, deedFile);
    }
    setBusy(false);
    router.push(`/assets/${r.data.id}`);
  };

  // The deed is already registered: ask to be linked to it instead (FR-AST-02 claim path, WP-0019).
  const requestLink = async () => {
    const r = await bff("asset-claims", { method: "POST", body: { ltd_number: deed.ltd_number, holder_party_id: holder, my_role: role } });
    if (r.ok) router.push("/assets/requests"); else setError(errorKey(r.status, r.data));
  };

  const card = "flex flex-col gap-3 rounded-lg border border-[var(--pt-line)] bg-[var(--pt-surface)] p-4";
  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-4 px-4 py-6">
      <h1 className="text-2xl font-semibold">{m("registerAsset")}</h1>
      <p className="text-sm text-[var(--pt-muted)]">{m("registryDisclaimer")}</p>

      <section className={card} aria-labelledby="step-who">
        <h2 id="step-who" className="text-lg font-semibold">{m("stepWho")}</h2>
        <div className="grid gap-3 md:grid-cols-2">
          <Field id="holder" label={m("holder")}>
            <select id="holder" className={inputClass} value={holder} onChange={(e) => setHolder(e.target.value)}>
              {holders?.map((h) => <option key={h.id} value={h.id}>{h.label}</option>)}
            </select>
          </Field>
          <Field id="my-role" label={m("myRoleOnAsset")}>
            <select id="my-role" className={inputClass} value={role} onChange={(e) => setRole(e.target.value)}>
              {ROLES.map((r) => <option key={r} value={r}>{m(`arole_${r}` as MessageKey)}</option>)}
            </select>
          </Field>
          <Field id="asset-type" label={m("assetType")}>
            <select id="asset-type" className={inputClass} value={assetType} onChange={(e) => setAssetType(e.target.value)}>
              {TYPES.map((ty) => <option key={ty} value={ty}>{m(`atype_${ty}` as MessageKey)}</option>)}
            </select>
          </Field>
          <Field id="nickname" label={m("nickname")}>
            <input id="nickname" className={inputClass} value={nickname} maxLength={120} onChange={(e) => setNickname(e.target.value)} />
          </Field>
        </div>
      </section>

      <section className={card} aria-labelledby="step-source">
        <h2 id="step-source" className="text-lg font-semibold">{m("sourceTitle")}</h2>
        <p className="text-sm text-[var(--pt-muted)]">{m("sourceHint")}</p>
        <SourceFields value={source} onChange={setSource} m={m} />
      </section>

      <section className={card} aria-labelledby="step-where">
        <h2 id="step-where" className="text-lg font-semibold">{m("stepWhere")}</h2>
        {location ? (
          <p data-testid="location-ready" className="rounded-md bg-[var(--pt-ok-bg)] p-2 text-sm">✓ {m("locationReady")}
            <button type="button" className="ml-2 underline" onClick={() => setLocation(null)}>{m("edit")}</button></p>
        ) : (
          <>
            <p className="text-sm text-[var(--pt-muted)]">{m("locationConfirmedHint")}</p>
            <LocationPicker embedded onConfirm={setLocation} />
          </>
        )}
      </section>

      <section className={card} aria-labelledby="step-deed">
        <h2 id="step-deed" className="text-lg font-semibold">{m("stepDeed")}</h2>
        <div className="flex gap-4 text-sm" role="radiogroup">
          <label className="flex items-center gap-2"><input type="radio" checked={withDeed} onChange={() => setWithDeed(true)} />{m("haveDeed")}</label>
          <label className="flex items-center gap-2"><input type="radio" checked={!withDeed} onChange={() => setWithDeed(false)} />{m("deedLater")}</label>
        </div>
        {withDeed && (
          <>
            <DeedScan lang={lang} file={deedFile} onFile={setDeedFile} onRead={applyScan} />
            <DeedForm value={deed} onChange={editDeed} lang={lang} suggested={suggested} />
          </>
        )}
      </section>

      {error && <Notice kind="error" testId="asset-error">{m(error)}</Notice>}
      {error === "errTitleTaken" && (
        <button type="button" data-testid="request-link" onClick={() => void requestLink()}
          className="self-start rounded-md border border-[var(--pt-brand)] px-3 py-2 text-[var(--pt-brand)]">{m("requestLink")}</button>
      )}
      <button type="button" disabled={!ready || busy} onClick={() => void submit()} data-testid="submit-asset"
        className="self-start rounded-md bg-[var(--pt-brand)] px-4 py-2 font-semibold text-[var(--pt-brand-ink)] disabled:opacity-40">
        {m("submitAsset")}
      </button>
    </main>
  );
}
