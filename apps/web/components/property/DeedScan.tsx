"use client";

import { applyDeedSuggestions, errorKey, type DeedDraft, type DeedOcrResult } from "@proptech/api-client";
import { t, type Lang, type MessageKey } from "@proptech/i18n";
import { useRef, useState } from "react";

import { bffUpload } from "@/components/bff";
import { Notice } from "@/components/Field";

const ACCEPT = "application/pdf,image/jpeg,image/png";
const MAX_BYTES = 10 * 1024 * 1024;

/**
 * Deed photo or PDF during registration (WP-0051): the file is read by the self-hosted Lao OCR and the
 * result goes to `onRead` as suggestions; the parent keeps the file and attaches it to the asset's deed
 * once the asset exists. Nothing is stored at this step.
 */
export function DeedScan({ lang, file, onFile, onRead }: {
  lang: Lang; file: File | null; onFile: (f: File | null) => void; onRead: (r: DeedOcrResult) => void;
}) {
  const m = (k: MessageKey) => t(lang, k);
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ kind: "ok" | "error"; key: MessageKey } | null>(null);

  const read = async (f: File) => {
    setNotice(null);
    if (f.size > MAX_BYTES) { setNotice({ kind: "error", key: "errFileTooLarge" }); return; }
    onFile(f);
    setBusy(true);
    const r = await bffUpload<DeedOcrResult>("ocr/deed", f);
    setBusy(false);
    if (!r.ok) { setNotice({ kind: "error", key: errorKey(r.status, r.data) }); return; }
    onRead(r.data);
    const found = Object.keys(r.data.fields).length + r.data.people.length;
    setNotice(found ? { kind: "ok", key: "deedScanDone" } : { kind: "error", key: "deedScanNothing" });
  };

  return (
    <div data-testid="deed-scan" className="flex flex-col gap-2 rounded-md border border-[var(--pt-line)] p-3">
      <p className="font-semibold">{m("deedScanTitle")}</p>
      <p className="text-sm text-[var(--pt-muted)]">{m("deedScanHint")}</p>
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor="deed-scan-file" className="cursor-pointer rounded-md border border-[var(--pt-brand)] px-3 py-1.5 text-[var(--pt-brand)]">
          {busy ? m("deedScanning") : m("deedScanChoose")}
        </label>
        <input id="deed-scan-file" data-testid="deed-scan-file" ref={input} type="file" accept={ACCEPT} className="sr-only" disabled={busy}
          onChange={(e) => { const f = e.target.files?.[0]; if (f) void read(f); e.target.value = ""; }} />
        {file && (
          <span className="flex items-center gap-2 text-sm">
            <span data-testid="deed-scan-name">{m("deedScanFile")}: {file.name}</span>
            <button type="button" className="underline" disabled={busy} onClick={() => { onFile(null); setNotice(null); }}>
              {m("deedScanRemove")}
            </button>
          </span>
        )}
      </div>
      <div aria-live="polite">
        {busy && <p className="text-sm">{m("deedScanning")}</p>}
        {notice && <Notice kind={notice.kind} testId="deed-scan-result">{m(notice.key)}</Notice>}
      </div>
    </div>
  );
}

/**
 * A deed draft that a scan can fill (WP-0051), shared by the new-asset page and a deed added later (WP-0128):
 * fields the scan filled stay marked until the person edits them, and the scanned file is kept to attach on save.
 */
export function useScannedDeed(initial: () => DeedDraft) {
  const [deed, setDeed] = useState(initial);
  const [deedFile, setDeedFile] = useState<File | null>(null);
  const [suggested, setSuggested] = useState<Record<string, "HIGH" | "LOW">>({});
  const applyScan = (scan: DeedOcrResult) => {
    const { draft, filled } = applyDeedSuggestions(deed, scan);
    setDeed(draft);
    setSuggested(Object.fromEntries(filled.map((k) => [k, k.startsWith("people.") ? "HIGH" : scan.fields[k]?.confidence ?? "HIGH"])));
  };
  const editDeed = (next: DeedDraft) => {
    // A field the person changes is theirs now: drop its scan mark.
    setSuggested((marks) => Object.fromEntries(Object.entries(marks).filter(([k]) => {
      if (k.startsWith("people.")) { const i = Number(k.slice(7)); return next.people[i]?.name_lo === deed.people[i]?.name_lo; }
      return next[k as keyof DeedDraft] === deed[k as keyof DeedDraft];
    })));
    setDeed(next);
  };
  const start = (draft: DeedDraft) => { setDeed(draft); setDeedFile(null); setSuggested({}); };
  return { deed, editDeed, applyScan, deedFile, setDeedFile, suggested, start };
}
