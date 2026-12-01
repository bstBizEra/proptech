"use client";

import { t, type Lang, type MessageKey } from "@proptech/i18n";
import { useCallback, useEffect, useState, type ReactNode } from "react";

import { bff, errorKey, type ErrorKey } from "./bff";
import { kb, openDocument, when } from "./DocumentsPanel";
import { Field, inputClass } from "./Field";
import { LoadFailed } from "./LoadFailed";
import type { CaseDocument, Decision } from "./orgTypes";

export type Evidence = { evidence_ref?: string; evidence_document_ids: string[] };

/** Evidence + reason form and the subject's decision history. Decisions are append-only server-side. */
export function ReviewPanel({ subjectType, subjectId, lang, children, onSubmit, onError, compact = false, needsCited = false }: {
  subjectType: "MANDATE" | "PARTY" | "TITLE" | "ASSET_RELATIONSHIP"; subjectId: string; lang: Lang;
  /** `cited` lets a caller require stored documents (e.g. ownership claims) on top of `ready`. */
  children: (submit: (action: string) => void, ready: boolean, cited: number) => ReactNode;
  /** Resolve true when the decision was recorded: the form then clears and the history reloads. */
  onSubmit: (action: string, evidence: Evidence, reason: string) => Promise<boolean | void>;
  onError: (key: MessageKey) => void;
  compact?: boolean;
  /** Verify also needs a cited document (ownership claims); listed among the unmet conditions. */
  needsCited?: boolean;
}) {
  const m = (k: MessageKey) => t(lang, k);
  const [history, setHistory] = useState<Decision[] | null>(null);
  const [docs, setDocs] = useState<CaseDocument[] | null>(null);
  const [cited, setCited] = useState<string[]>([]);
  const [evidence, setEvidence] = useState("");
  const [reason, setReason] = useState("");
  const [historyFailed, setHistoryFailed] = useState<ErrorKey | null>(null);
  const [docsFailed, setDocsFailed] = useState<ErrorKey | null>(null);
  const loadHistory = useCallback(() => {
    void bff<Decision[]>(`admin/decisions?subject_id=${subjectId}`).then((r) => {
      setHistoryFailed(r.ok ? null : errorKey(r.status, r.data));
      if (r.ok) setHistory(r.data);
    });
  }, [subjectId]);
  const loadDocs = useCallback(() => {
    void bff<CaseDocument[]>(`admin/documents?subject_type=${subjectType}&subject_id=${subjectId}`).then((r) => {
      setDocsFailed(r.ok ? null : errorKey(r.status, r.data));
      if (r.ok) setDocs(r.data);
    });
  }, [subjectType, subjectId]);
  useEffect(() => { loadHistory(); loadDocs(); }, [loadHistory, loadDocs]);
  const submit = async (action: string) => {
    const done = await onSubmit(action, { ...(evidence.trim() ? { evidence_ref: evidence.trim() } : {}), evidence_document_ids: cited },
      reason.trim());
    if (done) { setEvidence(""); setReason(""); setCited([]); loadHistory(); }
  };
  // A decision rests on cited documents, an out-of-band reference, or both (never on nothing).
  const ready = (evidence.trim().length >= 3 || cited.length > 0) && reason.trim().length >= 3;
  // Say what is missing instead of leaving the decision buttons silently disabled (WP-0116, UI-03).
  const unmet: MessageKey[] = [
    ...(evidence.trim().length >= 3 || cited.length > 0 ? [] : ["unmetEvidence" as const]),
    ...(reason.trim().length >= 3 ? [] : ["unmetReason" as const]),
    ...(needsCited && cited.length === 0 ? ["unmetCitedDoc" as const] : []),
  ];
  const toggle = (id: string) => setCited((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]));
  return (
    // The decision view (WP-0121): the evidence (history and case file) beside the decision from 1024 px, so a
    // reviewer reads and decides without scrolling between them; one column below that, decision last.
    <div className={`grid gap-4 lg:grid-cols-2 ${compact ? "" : "mt-3 border-t border-[var(--pt-line)] pt-3"}`}>
      <div className="flex flex-col gap-3" data-testid={`evidence-${subjectId}`}>
      <div>
        <h3 className="text-sm font-semibold">{m("history")}</h3>
        {historyFailed && history === null ? <LoadFailed lang={lang} error={historyFailed} onRetry={loadHistory} testId={`history-load-error-${subjectId}`} />
          : history === null ? <p className="text-sm">{m("loading")}</p> : history.length === 0 ? (
          <p className="text-sm text-[var(--pt-muted)]">{m("noHistory")}</p>
        ) : (
          <ol className="text-sm" data-testid={`history-${subjectId}`}>
            {history.map((d) => (
              <li key={d.id}>{when(d.decided_at, lang)} · {d.from_value} → {d.to_value} ·{" "}
                {d.document_ids.length ? `${d.document_ids.length} ${m("citedCount")}` : d.evidence_ref} · {d.reason}</li>
            ))}
          </ol>
        )}
      </div>
      <div>
        <h3 className="text-sm font-semibold">{m("caseFile")}</h3>
        {docsFailed && docs === null ? <LoadFailed lang={lang} error={docsFailed} onRetry={loadDocs} testId={`case-load-error-${subjectId}`} />
          : docs === null ? <p className="text-sm">{m("loading")}</p> : docs.length === 0 ? (
          <p className="text-sm text-[var(--pt-muted)]">{m("noDocuments")}</p>
        ) : (
          <ul className="flex flex-col gap-1 text-sm" data-testid={`case-${subjectId}`}>
            {docs.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center gap-2" data-testid={`case-doc-${d.original_filename}`}>
                <label className="flex items-center gap-2">
                  <input type="checkbox" disabled={d.scan_status !== "CLEAN"} checked={cited.includes(d.id)}
                    onChange={() => toggle(d.id)} aria-label={`${m("cite")}: ${d.original_filename}`} />
                  <span><strong>{m(`doc_${d.document_type}` as MessageKey)}</strong> · {d.original_filename} · {kb(d.size_bytes)} ·{" "}
                    {m(`scan_${d.scan_status}` as MessageKey)}{d.uploaded_by_name_lo ? ` · ${d.uploaded_by_name_lo}` : ""}</span>
                </label>
                {d.digest_seen_elsewhere && (
                  <span className="rounded bg-[var(--pt-warn-bg)] px-1.5 text-xs" data-testid="digest-warning">⚠ {m("digestSeenElsewhere")}</span>
                )}
                {d.scan_status === "CLEAN" && (
                  <button type="button" className="rounded-md border border-[var(--pt-line)] px-3 py-1.5"
                    onClick={() => void openDocument(d.id).then((err) => { if (err) onError(err); })}>{m("view")}</button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
      </div>
      <div className="flex flex-col gap-3" data-testid={`decision-${subjectId}`}>
      <Field id={`ev-${subjectId}`} label={`${m("evidenceRef")}${cited.length ? "" : " *"}`}
        hint={cited.length ? `${cited.length} ${m("citedCount")} · ${m("evidenceOptionalWhenCited")}` : m("evidenceHint")}>
        <input id={`ev-${subjectId}`} className={inputClass} value={evidence} maxLength={300}
          onChange={(e) => setEvidence(e.target.value)} />
      </Field>
      <Field id={`why-${subjectId}`} label={`${m("decisionReason")} *`}>
        <textarea id={`why-${subjectId}`} className={inputClass} value={reason} maxLength={1000} rows={2}
          onChange={(e) => setReason(e.target.value)} />
      </Field>
      <p className="text-sm text-[var(--pt-muted)]">{m("decisionSodNote")}</p>
      <div className="flex flex-wrap items-end gap-2">
        {children((action) => void submit(action), ready, cited.length)}
      </div>
      {unmet.length > 0 && (
        <ul className="list-disc ps-5 text-sm text-[var(--pt-muted)]" data-testid={`unmet-${subjectId}`}>
          {unmet.map((k) => <li key={k}>{m(k)}</li>)}
        </ul>
      )}
      </div>
    </div>
  );
}
