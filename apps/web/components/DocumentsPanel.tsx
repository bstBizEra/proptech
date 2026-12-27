"use client";

import { formatDateTime, submitKeys } from "@proptech/api-client";
import { t, type Lang, type MessageKey } from "@proptech/i18n";
import { useCallback, useEffect, useRef, useState } from "react";

import { bff, bffUpload, errorKey, type ErrorKey } from "./bff";
import { Field, inputClass, Notice } from "./Field";
import { SignInLink } from "./SignInRequired";
import { LoadFailed } from "./LoadFailed";
import type { StoredDocument } from "./orgTypes";

/** Event time as dd/mm/yyyy HH:mm in both languages (WP-0051). `lang` stays for call-site compatibility. */
export const when = (iso: string, _lang?: Lang) => formatDateTime(iso);
export const kb = (n: number) => `${Math.max(1, Math.round(n / 1024))} KB`;

/**
 * Open a stored document through a short-lived signed URL (FR-DOC-02). The tab is opened
 * synchronously (so popup blockers allow it) and detached from this page before navigating.
 */
export async function openDocument(id: string): Promise<MessageKey | null> {
  const tab = window.open("about:blank", "_blank");
  if (tab) tab.opener = null;
  const r = await bff<{ url: string }>(`documents/${id}/url`, { method: "POST" });
  if (!r.ok) { tab?.close(); return errorKey(r.status, r.data); }
  if (tab) tab.location.href = r.data.url; else window.location.assign(r.data.url);
  return null;
}

/** Evidence on one subject (a company or my mandate): list, open, upload (FR-DOC-01). */
export function DocumentsPanel({ subjectType, subjectId, types, title, hint, lang, testId, onUploaded, readOnly }: {
  subjectType: "PARTY" | "MANDATE" | "TITLE" | "ASSET" | "ASSET_RELATIONSHIP" | "PRICE_OBSERVATION" | "EVALUATION"; subjectId: string;
  types: readonly string[]; title: MessageKey; hint: MessageKey; lang: Lang; testId: string;
  /** Called after a stored upload, e.g. so a reviewer's case file can offer the new document for citing. */
  onUploaded?: () => void;
  /** WP-0062: list and open only (an archived asset takes no new documents). */
  readOnly?: boolean;
}) {
  const m = (k: MessageKey) => t(lang, k);
  const [docs, setDocs] = useState<StoredDocument[]>([]);
  const [docType, setDocType] = useState(types[0]!);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: "error" | "ok"; key: MessageKey } | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const query = `subject_type=${subjectType}&subject_id=${subjectId}`;
  const [failed, setFailed] = useState<ErrorKey | null>(null);
  const keys = useRef(submitKeys()).current;   // WP-0100: a retried upload of the same file is not stored twice

  const load = useCallback(async () => {
    const r = await bff<StoredDocument[]>(`documents?${query}`);
    setFailed(r.ok ? null : errorKey(r.status, r.data));
    if (r.ok) setDocs(r.data);
  }, [query]);
  useEffect(() => { void load(); }, [load]);

  const upload = async () => {
    if (!file) return;
    setBusy(true); setMessage(null);
    const key = keys.keyFor([query, docType, file.name, file.size, file.lastModified]);
    const r = await bffUpload(`documents?${query}&document_type=${docType}&filename=${encodeURIComponent(file.name)}`, file,
      { "Idempotency-Key": key });
    setBusy(false);
    if (r.ok) {
      keys.succeeded();
      setMessage({ kind: "ok", key: "uploaded" }); setFile(null);
      if (input.current) input.current.value = "";
      onUploaded?.();
    } else setMessage({ kind: "error", key: errorKey(r.status, r.data) });
    await load();
  };

  const open = async (id: string) => {
    const err = await openDocument(id);
    if (err) setMessage({ kind: "error", key: err });
  };

  return (
    <section aria-labelledby={`${testId}-h`} data-testid={testId}
      className="flex flex-col gap-3 rounded-lg border border-[var(--pt-line)] bg-[var(--pt-surface)] p-4">
      <h2 id={`${testId}-h`} className="font-semibold">{m(title)}</h2>
      <p className="text-sm text-[var(--pt-muted)]">{m(hint)}</p>

      {failed ? <LoadFailed lang={lang} error={failed} onRetry={() => void load()} testId={`${testId}-load-error`} />
        : docs.length === 0 ? <p className="text-sm text-[var(--pt-muted)]">{m("noDocuments")}</p> : (
        <ul className="flex flex-col divide-y divide-[var(--pt-line)] text-sm">
          {docs.map((d) => (
            <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 py-2" data-testid={`doc-${d.original_filename}`}>
              <span>
                <strong>{m(`doc_${d.document_type}` as MessageKey)}</strong> · {d.original_filename} · {kb(d.size_bytes)}
                <span className="text-[var(--pt-muted)]"> · {when(d.uploaded_at, lang)} · </span>
                <span data-testid="scan-status">{m(`scan_${d.scan_status}` as MessageKey)}</span>
              </span>
              {(d.scan_status === "CLEAN" || (d.scan_status === "PENDING" && d.uploaded_by_me)) && (
                <button type="button" onClick={() => void open(d.id)} className="rounded-md border border-[var(--pt-line)] px-2 py-1">
                  {m("view")}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {/* WP-0126: a file the scanner could not check yet stays closed to others; say why and what happens next. */}
      {!failed && docs.some((d) => d.scan_status === "PENDING") && (
        <p className="text-sm text-[var(--pt-muted)]" data-testid="scan-pending-hint">{m("scanPendingHint")}</p>
      )}

      {!readOnly && <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); void upload(); }}>
        <Field id={`${testId}-type`} label={m("documentType")}>
          <select id={`${testId}-type`} className={inputClass} value={docType} onChange={(e) => setDocType(e.target.value)}>
            {types.map((ty) => <option key={ty} value={ty}>{m(`doc_${ty}` as MessageKey)}</option>)}
          </select>
        </Field>
        <Field id={`${testId}-file`} label={m("chooseFile")}>
          {/* The native control speaks the browser's language, not the page's: a styled label in its place. */}
          <input id={`${testId}-file`} ref={input} type="file" accept="application/pdf,image/jpeg,image/png"
            className="peer sr-only" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          <label htmlFor={`${testId}-file`} className={`${inputClass} flex cursor-pointer items-center gap-3 peer-focus-visible:outline-2 peer-focus-visible:outline-[var(--pt-brand)]`}>
            <span className="shrink-0 rounded border border-[var(--pt-brand)] px-2 py-0.5 text-sm font-medium text-[var(--pt-brand)]">{m("fileChoose")}</span>
            <span className="truncate text-sm text-[var(--pt-muted)]">{file?.name ?? m("fileNone")}</span>
          </label>
        </Field>
        <button type="submit" disabled={!file || busy}
          className="rounded-md bg-[var(--pt-brand)] px-3 py-2 font-semibold text-[var(--pt-brand-ink)] disabled:opacity-40">
          {busy ? m("uploading") : m("upload")}
        </button>
      </form>}
      {message && <Notice kind={message.kind} testId={`${testId}-message`}>{m(message.key)}{message.key === "signInRequired" && <> <SignInLink lang={lang} /></>}</Notice>}
    </section>
  );
}
