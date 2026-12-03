"use client";

import { criteriaFromSiteFacts, submitKeys, type EvaluationSummary, type SiteFacts, type ValuationEligibility } from "@proptech/api-client";
import { t, type Lang, type MessageKey } from "@proptech/i18n";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { bff, errorKey, type ErrorKey } from "@/components/bff";
import { when } from "@/components/DocumentsPanel";
import { Field, inputClass, Notice } from "@/components/Field";
import { LoadFailed } from "@/components/LoadFailed";
import { money } from "@/components/property/money";

/**
 * Indicative valuation on an asset page (VS-2, FR-VAL): what is still missing before one can be
 * calculated, the six site questions, and the history of earlier valuations (never overwritten).
 */
/** `readOnly`: history only, no new request (WP-0062: an archived asset is not valued). */
export function ValuationPanel({ assetId, lang, readOnly, siteFacts }: { assetId: string; lang: Lang; readOnly?: boolean; siteFacts?: SiteFacts }) {
  const m = (k: MessageKey) => t(lang, k);
  const router = useRouter();
  const [elig, setElig] = useState<ValuationEligibility | null>(null);
  const [history, setHistory] = useState<EvaluationSummary[]>([]);
  const [party, setParty] = useState("");
  // WP-0128: answers already given as site facts start filled in, marked, and stay editable.
  const [fromFacts] = useState(() => criteriaFromSiteFacts(siteFacts));
  const [answers, setAnswers] = useState<Record<string, string>>(fromFacts);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);
  const [failed, setFailed] = useState<ErrorKey | null>(null);
  const keys = useRef(submitKeys()).current;   // WP-0100: a retried request cannot start a second valuation

  const load = useCallback(async () => {
    const [e, h] = await Promise.all([bff<ValuationEligibility>(`assets/${assetId}/valuation-eligibility`),
      bff<EvaluationSummary[]>(`assets/${assetId}/valuations`)]);
    const bad = !e.ok ? e : !h.ok ? h : null;
    setFailed(bad ? errorKey(bad.status, bad.data) : null);
    if (e.ok) { setElig(e.data); setParty((p) => p || e.data.eligible_parties[0]?.party_id || ""); }
    if (h.ok) setHistory(h.data);
  }, [assetId]);
  useEffect(() => { void load(); }, [load]);

  if (!elig) return failed ? <LoadFailed lang={lang} error={failed} onRetry={() => void load()} testId="valuation-load-error" /> : null;
  const codes = Object.keys(elig.criteria);
  const complete = codes.every((c) => answers[c]);
  const submit = async () => {
    setBusy(true); setError(null);
    const body = { party_id: party, criteria: answers };
    const r = await bff<{ id: string }>(`assets/${assetId}/valuations`, { method: "POST", body,
      headers: { "Idempotency-Key": keys.keyFor(body) } });
    setBusy(false);
    if (r.ok) keys.succeeded();
    if (r.ok) router.push(`/valuations/${r.data.id}`); else setError(errorKey(r.status, r.data));
  };

  const card = "flex flex-col gap-3 rounded-lg border border-[var(--pt-line)] bg-[var(--pt-surface)] p-4";
  return (
    <section className={card} aria-labelledby="valuation-h" data-testid="valuation-panel">
      <h2 id="valuation-h" className="text-lg font-semibold">{m("valuationTitle")}</h2>
      <p className="text-xs text-[var(--pt-muted)]" data-testid="valuation-disclaimer">{elig.disclaimer[lang]}</p>

      {readOnly ? null : elig.eligible_parties.length === 0 ? (
        <div data-testid="valuation-blocked">
          <p className="text-sm">{m("valuationNeeds")}</p>
          <ul className="list-disc pl-5 text-sm">
            {[...new Set(elig.blocked_parties.flatMap((p) => p.missing))].map((x) => (
              <li key={x} data-testid={`missing-${x}`}>{m(`miss_${x}` as MessageKey)}</li>
            ))}
          </ul>
        </div>
      ) : (
        <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
          {elig.eligible_parties.length > 1 && (
            <Field id="val-party" label={m("valuationFor")}>
              <select id="val-party" className={inputClass} value={party} onChange={(e) => setParty(e.target.value)}>
                {elig.eligible_parties.map((p) => <option key={p.party_id} value={p.party_id}>{p.party_name_lo} — {m(`arole_${p.role}` as MessageKey)}</option>)}
              </select>
            </Field>
          )}
          {/* WP-0129 (fix E): said before asking, not after - this request goes to a valuer, who is notified. */}
          {elig.review_expected.length > 0 && (
            <Notice kind="ok" testId="valuation-review-expected">
              {m("valuationGoesToValuer")} {elig.review_expected.map((r) => m(`review_${r}` as MessageKey)).join(" ")}
            </Notice>
          )}
          <div>
            <h3 className="font-semibold">{m("criteriaTitle")}</h3>
            <p className="text-xs text-[var(--pt-muted)]">{m("criteriaHint")}</p>
          </div>
          <div className="grid gap-3 md:grid-cols-3">
            {codes.map((c) => (
              <Field key={c} id={`crit-${c}`} label={`${m(`crit_${c}` as MessageKey)} *`}>
                <select id={`crit-${c}`} className={inputClass} value={answers[c] ?? ""}
                  onChange={(e) => setAnswers({ ...answers, [c]: e.target.value })}>
                  <option value="">—</option>
                  {elig.criteria[c]!.map((l) => <option key={l} value={l}>{m(`lvl_${c}_${l}` as MessageKey)}</option>)}
                </select>
                {answers[c] && answers[c] === fromFacts[c] && (
                  <span className="text-xs text-[var(--pt-muted)]" data-testid={`crit-${c}-from-facts`}>{m("fromSiteFacts")}</span>
                )}
              </Field>
            ))}
          </div>
          {error && <Notice kind="error" testId="valuation-error">{m(error)}</Notice>}
          <button type="submit" disabled={!complete || !party || busy} data-testid="request-valuation"
            className="self-start rounded-md bg-[var(--pt-brand)] px-4 py-2 font-semibold text-[var(--pt-brand-ink)] disabled:opacity-40">
            {m("requestValuation")}
          </button>
        </form>
      )}

      {failed && <LoadFailed lang={lang} error={failed} onRetry={() => void load()} testId="valuation-load-error" />}
      {history.length > 0 && (
        <div>
          <h3 className="font-semibold">{m("valuationHistory")}</h3>
          <ul className="flex flex-col gap-1 text-sm" data-testid="valuation-history">
            {history.map((v) => (
              <li key={v.id} data-testid={`valuation-${v.evaluation_no}`}>
                <a className="text-[var(--pt-brand)] underline" href={`/valuations/${v.id}`}>{v.evaluation_no}</a>
                {" "}· {when(v.created_at, lang)} ·{" "}
                {v.outcome === "ISSUED" ? `${money(v.indicative_value, v.currency)} (${m(`conf_${v.confidence}` as MessageKey)})`
                  : m(`outcome_${v.outcome}` as MessageKey)}
                {v.evaluation_type === "PROFESSIONAL_REVIEW" && ` · ${m("type_PROFESSIONAL_REVIEW")}`}
                {v.superseded && <span className="text-[var(--pt-muted)]"> · {m("superseded")}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
