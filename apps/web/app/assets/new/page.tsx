"use client";

import { deedMissing, invalidFields, submitKeys, type AssetDetail, type ConfirmedLocation } from "@proptech/api-client";
import { t, type MessageKey } from "@proptech/i18n";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { bff, bffUpload, errorKey } from "@/components/bff";
import { CONTACT_DEED_KEY, DEED_UPLOAD_FAILED_KEY, remember } from "@/components/handoff";
import { DeedForm, deedReady, emptyDeed, toPayload } from "@/components/property/DeedForm";
import { DeedScan, useScannedDeed } from "@/components/property/DeedScan";
import { Field, inputClass, Notice } from "@/components/Field";
import { LoadFailed } from "@/components/LoadFailed";
import { SignInLink } from "@/components/SignInRequired";
import { LocationPicker } from "@/components/LocationPicker";
import { askingPriceValid, emptySource, SourceFields, sourcePayload, sourceUrlValid, type Source } from "@/components/property/SourceFields";
import { useHolders } from "@/components/property/useHolders";
import { useLang } from "@/components/useLang";
import { WorkspaceShell } from "@/components/WorkspaceShell";

const ROLES = ["OWNER", "CO_OWNER", "SPOUSE", "AUTHORIZED_REPRESENTATIVE", "BENEFICIAL_OWNER", "BORROWER",
  "VALUATION_REQUESTER", "PROPERTY_MANAGER"] as const;
const TYPES = ["LAND", "LAND_AND_BUILDING", "CONDO"] as const;

/** Register an asset (FR-AST-02) in three steps, as on mobile (WP-0155): who and what → where (location picker) → deed Sections 01–08. */
const STEPS = ["who", "where", "deed"] as const;
type Step = (typeof STEPS)[number];
const STEP_TITLE = { who: "stepWho", where: "stepWhere", deed: "stepDeed" } as const;
export default function NewAssetPage() {
  const [lang] = useLang();
  const m = (k: MessageKey) => t(lang, k);
  const router = useRouter();
  const { holders, failed: holdersFailed } = useHolders(m("myself"));
  const [holder, setHolder] = useState("");
  const [role, setRole] = useState<string>("OWNER");
  const [assetType, setAssetType] = useState<string>("LAND");
  const [nickname, setNickname] = useState("");
  const [source, setSource] = useState<Source>({ ...emptySource, price: "" });
  const [location, setLocation] = useState<ConfirmedLocation | null>(null);
  const [withDeed, setWithDeed] = useState(true);
  const [step, setStep] = useState<Step>("who");
  // WP-0051: the deed file read by Lao OCR; fields it filled stay marked until the person edits them.
  const { deed, editDeed, applyScan, deedFile, setDeedFile, suggested } = useScannedDeed(emptyDeed);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);
  const [badFields, setBadFields] = useState<string[]>([]);   // WP-0143: fields the API refused, named under the error
  const keys = useRef(submitKeys()).current;   // WP-0100: trying again after an error cannot register the asset twice

  useEffect(() => {
    if (holders?.length === 0) setError("errNeedProfile");
    else if (holders && !holder) setHolder(holders[0]!.id);
  }, [holders, holder]);

  const whoReady = !!holder && sourceUrlValid(source) && askingPriceValid(source);
  const go = (s: Step) => { setStep(s); window.scrollTo({ top: 0 }); };
  const ready = !!holder && !!location && (!withDeed || deedReady(deed)) && sourceUrlValid(source) && askingPriceValid(source);
  // WP-0143: say what still keeps the button greyed out instead of leaving the person to guess.
  const missing: MessageKey[] = [...(location ? [] : ["needLocation" as const]), ...(withDeed ? deedMissing(deed) : []),
    ...(sourceUrlValid(source) ? [] : ["needSourceUrl" as const])];
  const fieldLabel = (f: string) => {
    const el = document.getElementById(`deed-${f}`) ?? document.getElementById(f);
    return { el, label: (el && document.querySelector(`label[for="${el.id}"]`)?.textContent?.replace(/\s*\*$/, "")) || f };
  };
  const submit = async () => {
    if (!location) return;
    setBusy(true); setError(null); setBadFields([]);
    const body = {
      holder_party_id: holder, my_role: role, asset_type: assetType, nickname: nickname.trim() || null,
      location: { province_id: location.province_id, district_id: location.district_id, village_id: location.village_id,
        village_missing_reason: location.village_missing_reason, point: location.point, point_source: location.point_source },
      title: withDeed ? toPayload(deed) : null, ...sourcePayload(source),
    };
    const r = await bff<AssetDetail>("assets", { method: "POST", body, headers: { "Idempotency-Key": keys.keyFor(body) } });
    if (!r.ok) {
      setBusy(false); setError(errorKey(r.status, r.data));
      const bad = r.status === 422 ? invalidFields(r.data) : [];
      setBadFields(bad);
      // A refused field may sit in an earlier step: open that step, then focus the field.
      const el = bad[0] ? fieldLabel(bad[0]).el : null;
      const own = el?.closest("[data-step]")?.getAttribute("data-step") as Step | null | undefined;
      if (own) setStep(own);
      setTimeout(() => el?.focus());
      return;
    }
    keys.succeeded();
    // Attach the scanned deed file to the new deed (same checks as any document upload). A failure here
    // does not undo the registration: the asset page lets the person attach it again.
    if (withDeed && deedFile && r.data.title) {
      const up = await bffUpload(`documents?subject_type=TITLE&subject_id=${r.data.title.id}&document_type=LAND_TITLE_DEED`
        + `&filename=${encodeURIComponent(deedFile.name)}`, deedFile).catch(() => null);
      // WP-0126: say so on the asset page instead of dropping the failure silently.
      if (!up?.ok) remember(`${DEED_UPLOAD_FAILED_KEY}:${r.data.id}`, up ? errorKey(up.status, up.data) : "networkError");
    }
    setBusy(false);
    router.push(`/assets/${r.data.id}`);
  };

  const card = "flex flex-col gap-3 rounded-lg border border-[var(--pt-line)] bg-[var(--pt-surface)] p-4";
  return (
    <WorkspaceShell lang={lang} title={m("registerAsset")}
      crumbs={[{ label: m("navGroupProperty") }, { label: m("assetsTitle"), href: "/assets" }, { label: m("registerAsset") }]}>
      {holdersFailed && <LoadFailed lang={lang} error={holdersFailed} onRetry={() => window.location.reload()} testId="holders-load-error" />}
      <p className="text-sm text-[var(--pt-muted)]">{m("registryDisclaimer")}</p>
      {/* WP-0143: a person with no profile learns it before filling the form, not at the bottom. */}
      {error === "errNeedProfile" && (
        <Notice kind="error" testId="asset-error">
          {m(error)} <Link href="/profile" className="font-semibold underline" data-testid="go-profile">{m("goToProfile")}</Link>
        </Notice>
      )}

      <ol className="flex flex-wrap gap-x-6 gap-y-1 text-sm" data-testid="register-steps">
        {STEPS.map((s) => (
          <li key={s} aria-current={s === step ? "step" : undefined}
            className={s === step ? "font-semibold text-[var(--pt-ink)]" : "text-[var(--pt-muted)]"}>
            {m(STEP_TITLE[s])}
          </li>
        ))}
      </ol>

      <div data-step="who" hidden={step !== "who"} className="flex flex-col gap-4">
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
      <button type="button" disabled={!whoReady} onClick={() => go("where")} data-testid="to-where"
        className="self-start rounded-md bg-[var(--pt-brand)] px-4 py-2 font-semibold text-[var(--pt-brand-ink)] disabled:opacity-40">
        {m("next")}
      </button>
      </div>

      <section className={card} aria-labelledby="step-where" data-step="where" hidden={step !== "where"}>
        <h2 id="step-where" className="text-lg font-semibold">{m("stepWhere")}</h2>
        {location ? (
          <p data-testid="location-ready" className="rounded-md bg-[var(--pt-ok-bg)] p-2 text-sm">✓ {m("locationReady")}
            <button type="button" className="ml-2 underline" onClick={() => setLocation(null)}>{m("edit")}</button></p>
        ) : step === "where" && (   // the map mounts only while its step shows, so it sizes itself
          <>
            <p className="text-sm text-[var(--pt-muted)]">{m("locationConfirmedHint")}</p>
            <LocationPicker embedded onConfirm={(l) => { setLocation(l); go("deed"); }} />
          </>
        )}
        <div className="flex gap-2">
          <button type="button" className="rounded-md border border-[var(--pt-line)] px-4 py-2" onClick={() => go("who")}
            data-testid="back-to-who">{m("back")}</button>
          {location && <button type="button" onClick={() => go("deed")} data-testid="to-deed"
            className="rounded-md bg-[var(--pt-brand)] px-4 py-2 font-semibold text-[var(--pt-brand-ink)]">{m("next")}</button>}
        </div>
      </section>

      <div data-step="deed" hidden={step !== "deed"} className="flex flex-col gap-4">
      {location && (
        <p data-testid="location-summary" className="text-sm">✓ {m("locationReady")}
          <button type="button" className="ml-2 underline" onClick={() => go("where")}>{m("edit")}</button></p>
      )}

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

      {error && error !== "errNeedProfile" && (
        <Notice kind="error" testId="asset-error">
          {m(error)}
          {badFields.length > 0 && <> {m("checkTheseFields")} {badFields.map((f) => fieldLabel(f).label).join(", ")}</>}
          {/* WP-0126: every refusal here leaves a way forward. */}
          {error === "signInRequired" && <> <SignInLink lang={lang} /></>}
          {(error === "errNeedConsent" || error === "errNeedVerified") && <> <Link href="/start" className="font-semibold underline" data-testid="go-start">{m("startOpen")}</Link></>}
          {error === "errTitleTaken" && <> <Link href="/contact" className="font-semibold underline" data-testid="contact-about-deed"
            onClick={() => remember(CONTACT_DEED_KEY, deed.ltd_number.trim())}>{m("contactAboutDeed")}</Link></>}
        </Notice>
      )}
      {!ready && holder && missing.length > 0 && (
        <p className="text-sm text-[var(--pt-muted)]" data-testid="submit-missing">
          {m("stillNeeded")} {missing.map((k) => m(k)).join(", ")}
        </p>
      )}
      <button type="button" disabled={!ready || busy} onClick={() => void submit()} data-testid="submit-asset"
        className="self-start rounded-md bg-[var(--pt-brand)] px-4 py-2 font-semibold text-[var(--pt-brand-ink)] disabled:opacity-40">
        {m("submitAsset")}
      </button>
      <button type="button" className="self-start text-sm underline" onClick={() => go("where")} data-testid="back-to-where">{m("back")}</button>
      </div>
    </WorkspaceShell>
  );
}
