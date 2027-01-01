"use client";

import type { Evaluation, ListingLead, ReviewCase, ZoneMarket } from "@proptech/api-client";
import { t, type Lang, type MessageKey } from "@proptech/i18n";
import { useCallback, useEffect, useRef, useState } from "react";

import { bff, errorKey, type ErrorKey } from "@/components/bff";
import { DocumentsPanel, openDocument, when } from "@/components/DocumentsPanel";
import { Field, inputClass, Notice } from "@/components/Field";
import { LoadFailed } from "@/components/LoadFailed";
import { CaseFile } from "@/components/property/CaseFile";
import { money } from "@/components/property/money";
import type { CaseDocument } from "@/components/orgTypes";

const DECLINE_REASONS = ["SITE_INSPECTION_NEEDED", "INSUFFICIENT_INFORMATION", "OUTSIDE_SCOPE", "TITLE_CONCERN"] as const;
type Message = { kind: "error" | "ok"; key: MessageKey } | null;

/**
 * Professional review of a valuation that needs a person (WP-0022): one reviewer proposes to issue a
 * figure or to decline, a different reviewer approves or returns it. An approval issues a new,
 * immutable evaluation; the case here never changes.
 */
export function ReviewDesk({ evaluation, lang }: { evaluation: Evaluation; lang: Lang }) {
  const m = (k: MessageKey) => t(lang, k);
  const id = evaluation.id;
  const [rc, setRc] = useState<ReviewCase | null>(null);
  const [docs, setDocs] = useState<CaseDocument[]>([]);
  const [kind, setKind] = useState<"ISSUE" | "DECLINE">("ISSUE");
  const [criteria, setCriteria] = useState<Record<string, string>>(() => {
    const { POI_PROXIMITY: _poi, ...declared } = evaluation.criteria;   // the derived POI level is not re-declared
    return declared;
  });
  const [form, setForm] = useState({ reference_unit_price: "", range_low_unit_price: "", range_high_unit_price: "",
    building_value: "", confidence: "MEDIUM", decline_reason: "SITE_INSPECTION_NEEDED" });
  const [cited, setCited] = useState<string[]>([]);
  const [reason, setReason] = useState("");
  const [decisionReason, setDecisionReason] = useState("");
  const [confirming, setConfirming] = useState(false);
  const confirmRef = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (confirming) confirmRef.current?.focus(); }, [confirming]);
  const [message, setMessage] = useState<Message>(null);
  const [failed, setFailed] = useState<ErrorKey | null>(null);

  const load = useCallback(async () => {
    const [r, d] = await Promise.all([bff<ReviewCase>(`admin/valuations/${id}/review`),
      bff<CaseDocument[]>(`admin/documents?subject_type=EVALUATION&subject_id=${id}`)]);
    const bad = !r.ok ? r : !d.ok ? d : null;
    setFailed(bad ? errorKey(bad.status, bad.data) : null);
    if (r.ok) setRc(r.data);
    if (d.ok) setDocs(d.data);
  }, [id]);
  useEffect(() => { void load(); }, [load]);
  if (!rc) return failed ? <LoadFailed lang={lang} error={failed} onRetry={() => void load()} testId="review-load-error" /> : null;

  const hasBuilding = rc.asset_type !== "LAND";
  const pending = rc.proposals.find((p) => p.id === rc.pending_proposal_id);
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value });
  const ready = reason.trim().length >= 3 && (kind === "DECLINE" || (cited.length > 0
    && Number(form.range_low_unit_price) > 0 && Number(form.reference_unit_price) >= Number(form.range_low_unit_price)
    && Number(form.range_high_unit_price) >= Number(form.reference_unit_price)
    && (!hasBuilding || Number(form.building_value) > 0) && Object.keys(rc.criteria).every((c) => criteria[c])));

  const propose = async () => {
    setMessage(null);
    const body = kind === "DECLINE"
      ? { kind, reason: reason.trim(), decline_reason: form.decline_reason, evidence_document_ids: cited }
      : { kind, reason: reason.trim(), evidence_document_ids: cited, criteria, confidence: form.confidence,
          reference_unit_price: form.reference_unit_price, range_low_unit_price: form.range_low_unit_price,
          range_high_unit_price: form.range_high_unit_price, building_value: hasBuilding ? form.building_value : "0" };
    const r = await bff<ReviewCase>(`admin/valuations/${id}/proposals`, { method: "POST", body });
    if (r.ok) { setRc(r.data); setReason(""); setCited([]); setMessage({ kind: "ok", key: "saved" }); }
    else setMessage({ kind: "error", key: errorKey(r.status, r.data) });
  };
  const decide = async (decision: "APPROVE" | "RETURN") => {
    setMessage(null);
    const r = await bff<ReviewCase>(`admin/valuation-proposals/${pending!.id}/decision`, { method: "POST",
      body: { decision, reason: decisionReason.trim() } });
    if (r.ok) { setRc(r.data); setDecisionReason(""); setMessage({ kind: "ok", key: "decided" }); }
    else setMessage({ kind: "error", key: errorKey(r.status, r.data) });
  };

  const card = "flex flex-col gap-3 rounded-lg border-2 border-[var(--pt-brand)] bg-[var(--pt-surface)] p-4";
  const primary = "rounded-md bg-[var(--pt-brand)] px-3 py-1.5 font-semibold text-[var(--pt-brand-ink)] disabled:opacity-40";
  const secondary = "rounded-md border border-[var(--pt-line)] px-3 py-1.5 disabled:opacity-40";
  return (
    <section className={card} aria-labelledby="desk-h" data-testid="review-desk">
      <div>
        <h2 id="desk-h" className="text-lg font-semibold">{m("reviewDesk")}</h2>
        <p className="text-sm text-[var(--pt-muted)]">{m("reviewDeskHint")}</p>
      </div>
      <CaseFile snapshot={evaluation.snapshot} buildings={rc.buildings ?? []} lang={lang} />
      {message && <Notice kind={message.kind} testId="review-message">{m(message.key)}</Notice>}

      {rc.proposals.length > 0 && (
        <ol className="flex flex-col gap-2 text-sm" data-testid="review-proposals">
          {rc.proposals.map((p) => (
            <li key={p.id} className="rounded-md border border-[var(--pt-line)] p-2" data-testid={`proposal-${p.kind}`}>
              <p><strong>{m(`kind_${p.kind}` as MessageKey)}</strong> · {when(p.proposed_at, lang)}
                {p.proposed_by_me && ` · ${m("you")}`} · {p.cited_document_ids.length} {m("citedCount")}</p>
              {p.preview && (
                <p data-testid="proposal-preview">{m("proposalPreview")}: <strong>{money(p.preview.indicative_value, evaluation.currency)}</strong>
                  {" "}({money(p.preview.range_low_value, evaluation.currency)} – {money(p.preview.range_high_value, evaluation.currency)})
                  {" "}· {money(p.reference_unit_price, evaluation.currency)} / m² · {m(`conf_${p.confidence}` as MessageKey)}
                  {Number(p.building_value) > 0 && ` · ${m("buildingValue")} ${money(p.building_value, evaluation.currency)}`}
                  {p.preview.guard_band_overridden && <span className="text-[var(--pt-warn-ink,inherit)]"> · ⚠ {m("guardBandOverride")}</span>}</p>
              )}
              {p.decline_reason && <p>{m(`review_${p.decline_reason}` as MessageKey)}</p>}
              <p className="text-[var(--pt-muted)]">{p.reason}</p>
              {p.decision && (
                <p data-testid="proposal-decision"><strong>{m(`decision_${p.decision}` as MessageKey)}</strong> · {p.decision_reason}
                  {p.resulting_evaluation_id && <> · <a className="text-[var(--pt-brand)] underline" data-testid="open-result"
                    href={`/valuer/cases/${p.resulting_evaluation_id}`}>{m("openResult")}</a></>}</p>
              )}
            </li>
          ))}
        </ol>
      )}

      {!rc.open && <p className="text-sm" data-testid="case-closed">{m("caseClosed")}</p>}

      {rc.open && pending && (pending.proposed_by_me ? (
        <p className="text-sm" data-testid="waiting-other">{m("waitingOtherReviewer")}</p>
      ) : (
        <div className="flex flex-col gap-2" data-testid="decide-proposal">
          <Field id="dec-why" label={`${m("decisionReason")} *`}>
            <input id="dec-why" className={inputClass} value={decisionReason} onChange={(e) => setDecisionReason(e.target.value)} />
          </Field>
          {confirming ? (
            // Issuing publishes to the customer, so it takes a second, deliberate click (WP-0103).
            <div role="group" aria-labelledby="issue-confirm-text" data-testid="issue-confirm"
              className="flex flex-col gap-2 rounded-md bg-[var(--pt-warn-bg)] p-3 text-sm">
              <p id="issue-confirm-text">{m("issueConfirm")}</p>
              <div className="flex gap-2">
                <button type="button" ref={confirmRef} className={primary}
                  onClick={() => { setConfirming(false); void decide("APPROVE"); }}>{m("issueConfirmYes")}</button>
                <button type="button" className={secondary} onClick={() => setConfirming(false)}>{m("cancel")}</button>
              </div>
            </div>
          ) : (
            <div className="flex gap-2">
              <button type="button" className={primary} disabled={decisionReason.trim().length < 3} onClick={() => setConfirming(true)}>{m("approve")}</button>
              <button type="button" className={secondary} disabled={decisionReason.trim().length < 3} onClick={() => void decide("RETURN")}>{m("returnProposal")}</button>
            </div>
          )}
        </div>
      ))}

      {rc.open && !pending && (
        <form className="flex flex-col gap-3" data-testid="proposal-form" onSubmit={(e) => { e.preventDefault(); void propose(); }}>
          <div className="flex gap-4 text-sm" role="radiogroup" aria-label={m("proposalKind")}>
            {(["ISSUE", "DECLINE"] as const).map((k) => (
              <label key={k} className="flex items-center gap-2"><input type="radio" checked={kind === k} onChange={() => setKind(k)} />{m(`kind_${k}` as MessageKey)}</label>
            ))}
          </div>
          {kind === "ISSUE" ? (<>
            <div className="grid gap-3 md:grid-cols-3">
              {Object.entries(rc.criteria).map(([c, levels]) => (
                <Field key={c} id={`rc-${c}`} label={m(`crit_${c}` as MessageKey)}>
                  <select id={`rc-${c}`} className={inputClass} value={criteria[c] ?? ""} onChange={(e) => setCriteria({ ...criteria, [c]: e.target.value })}>
                    {levels.map((l) => <option key={l} value={l}>{m(`lvl_${c}_${l}` as MessageKey)}</option>)}
                  </select>
                </Field>
              ))}
            </div>
            <PriceReference evaluation={evaluation} m={m}
              onUse={(z) => setForm({ ...form, range_low_unit_price: String(Number(z.range_low)),
                reference_unit_price: String(Number(z.reference_unit_price)), range_high_unit_price: String(Number(z.range_high)) })} />
            <div className="grid gap-3 md:grid-cols-4">
              <Field id="rc-low" label={`${m("rangeLow")} *`}><input id="rc-low" inputMode="decimal" className={inputClass} value={form.range_low_unit_price} onChange={set("range_low_unit_price")} /></Field>
              <Field id="rc-ref" label={`${m("unitPrice")} *`}><input id="rc-ref" inputMode="decimal" className={inputClass} value={form.reference_unit_price} onChange={set("reference_unit_price")} /></Field>
              <Field id="rc-high" label={`${m("rangeHigh")} *`}><input id="rc-high" inputMode="decimal" className={inputClass} value={form.range_high_unit_price} onChange={set("range_high_unit_price")} /></Field>
              <Field id="rc-conf" label={m("reviewerConfidence")}>
                <select id="rc-conf" className={inputClass} value={form.confidence} onChange={set("confidence")}>
                  {["HIGH", "MEDIUM", "LOW"].map((x) => <option key={x} value={x}>{m(`conf_${x}` as MessageKey)}</option>)}
                </select>
              </Field>
              {hasBuilding && (
                <Field id="rc-building" label={`${m("buildingValueInput")} *`}><input id="rc-building" inputMode="decimal" className={inputClass} value={form.building_value} onChange={set("building_value")} /></Field>
              )}
            </div>
          </>) : (
            <Field id="rc-decline" label={m("declineReason")}>
              <select id="rc-decline" className={inputClass} value={form.decline_reason} onChange={set("decline_reason")}>
                {DECLINE_REASONS.map((x) => <option key={x} value={x}>{m(`review_${x}` as MessageKey)}</option>)}
              </select>
            </Field>
          )}
          <div>
            <h3 className="text-sm font-semibold">{m("caseFile")}</h3>
            <ul className="text-sm" data-testid="review-case-file">
              {failed && <li><LoadFailed lang={lang} error={failed} onRetry={() => void load()} testId="review-load-error" /></li>}
              {!failed && docs.length === 0 && <li className="text-[var(--pt-muted)]">{m("noDocuments")}</li>}
              {docs.map((d) => (
                <li key={d.id} className="flex items-center gap-2" data-testid={`case-doc-${d.original_filename}`}>
                  <label className="flex items-center gap-2">
                    <input type="checkbox" disabled={d.scan_status !== "CLEAN"} checked={cited.includes(d.id)}
                      onChange={() => setCited((c) => (c.includes(d.id) ? c.filter((x) => x !== d.id) : [...c, d.id]))} />
                    {m(`doc_${d.document_type}` as MessageKey)} · {d.original_filename} · {m(`scan_${d.scan_status}` as MessageKey)}
                  </label>
                  {d.scan_status === "CLEAN" && <button type="button" className="rounded-md border border-[var(--pt-line)] px-2" onClick={() => void openDocument(d.id)}>{m("view")}</button>}
                </li>
              ))}
            </ul>
          </div>
          <Field id="rc-why" label={`${m("decisionReason")} *`}>
            <textarea id="rc-why" className={inputClass} rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
          </Field>
          <button type="submit" className={`${primary} self-start`} disabled={!ready}>{m("propose")}</button>
        </form>
      )}

      {rc.open && (
        <DocumentsPanel subjectType="EVALUATION" subjectId={id} lang={lang} testId="review-docs" onUploaded={() => void load()}
          types={["MARKET_EVIDENCE", "SITE_PHOTO", "OTHER"]} title="reviewWorksheets" hint="reviewWorksheetsHint" />
      )}
    </section>
  );
}

/**
 * WP-0153: what to weigh the per-m² figures against, next to the fields - the area's price now (the case may have been
 * calculated before any price existed), the figure at calculation, and the owner's own asking price. The reviewer decides;
 * "use" only fills the fields.
 */
function PriceReference({ evaluation, m, onUse }: { evaluation: Evaluation; m: (k: MessageKey) => string; onUse: (z: ZoneMarket) => void }) {
  const [lead, setLead] = useState<ListingLead | null>(null);
  const [zone, setZone] = useState<ZoneMarket | null>(null);
  useEffect(() => {
    void bff<ListingLead>(`admin/valuations/${evaluation.id}/listing`).then(async (l) => {
      if (!l.ok) return;
      setLead(l.data);
      const z = await bff<ZoneMarket>(`admin/market/zone?district_id=${l.data.district_id}`
        + `${l.data.village_id ? `&village_id=${l.data.village_id}` : ""}&currency=${evaluation.currency}`);
      if (z.ok) setZone(z.data);
    });
  }, [evaluation.id, evaluation.currency]);
  if (!lead) return null;
  const asking = lead.asking_price && Number(lead.deed_area_sqm) > 0 ? Number(lead.asking_price) / Number(lead.deed_area_sqm) : null;
  const usable = zone?.reference_unit_price && zone.range_low && zone.range_high;
  return (
    <div className="flex flex-col gap-2 rounded-md bg-[var(--pt-brand-tint)] p-3 text-sm" data-testid="price-reference">
      <dl className="grid gap-x-4 gap-y-1 sm:grid-cols-[auto_1fr]">
        <dt className="font-medium">{m("refAreaNow")}</dt>
        <dd data-testid="ref-area-now" data-numeric>{usable
          ? `${money(zone!.reference_unit_price!, zone!.currency)} (${money(zone!.range_low!, zone!.currency)} – ${money(zone!.range_high!, zone!.currency)}) · ${zone!.eligible_count} ${m("evidenceCount")}`
          : <>{m("refAreaNone")} <a className="font-semibold text-[var(--pt-brand)] underline" href={`/valuer/market?valuation=${evaluation.id}`}>{m("addToSurvey")}</a></>}</dd>
        <dt className="font-medium">{m("refAtCalculation")}</dt>
        <dd data-numeric>{evaluation.reference_unit_price ? money(evaluation.reference_unit_price, evaluation.currency) : "—"}</dd>
        <dt className="font-medium">{m("refOwnerAsking")}</dt>
        <dd data-testid="ref-owner-asking" data-numeric>{asking ? money(asking.toFixed(2), lead.asking_currency) : "—"}</dd>
      </dl>
      {usable && (
        <button type="button" data-testid="use-area-range" onClick={() => onUse(zone!)}
          className="self-start rounded-md border border-[var(--pt-brand)] px-3 py-1.5 font-semibold text-[var(--pt-brand)]">{m("useAreaRange")}</button>
      )}
    </div>
  );
}
