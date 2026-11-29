"use client";

import type { AssetDetail } from "@proptech/api-client";
import type { MessageKey } from "@proptech/i18n";
import { useState } from "react";

import { bff, errorKey } from "@/components/bff";
import { Field, inputClass, Notice } from "@/components/Field";

/** WP-0062 slice 3: archive an asset (kept with its history, read-only) or restore it. */
export function AssetLifecycle({ asset, onChanged, onReload, m, canChange }: {
  asset: AssetDetail; onChanged: (a: AssetDetail) => void; onReload: () => void; m: (k: MessageKey) => string;
  /** Owners only: others see the archived banner without the Restore button. */
  canChange: boolean }) {
  const archived = asset.status === "ARCHIVED";
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);

  const submit = async () => {
    setBusy(true); setError(null);
    const r = await bff<AssetDetail>(`assets/${asset.id}/${archived ? "restore" : "archive"}`, { method: "POST",
      headers: { "If-Match": `"${asset.record_version}"` }, body: { reason: reason.trim() } });
    setBusy(false);
    if (r.ok) { setOpen(false); setReason(""); onChanged(r.data); } else setError(errorKey(r.status, r.data));
  };

  return (
    <section aria-labelledby="lifecycle-h" data-testid="asset-lifecycle"
      className={`flex flex-col gap-3 rounded-lg border p-4 border-[var(--pt-line)] ${archived ? "bg-[var(--pt-warn-bg)]" : "bg-[var(--pt-surface)]"}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="lifecycle-h" className="font-semibold">{archived ? m("assetArchivedTitle") : m("assetLifecycleTitle")}</h2>
        {!open && canChange && (
          <button type="button" data-testid={archived ? "restore-asset" : "archive-asset"} onClick={() => setOpen(true)}
            className="rounded-md border border-[var(--pt-line)] px-3 py-1.5 text-sm">{m(archived ? "restoreAsset" : "archiveAsset")}</button>
        )}
      </div>
      <p className="text-sm text-[var(--pt-muted)]" data-testid="lifecycle-hint">{m(archived ? "assetArchivedHint" : "archiveHint")}</p>
      {open && (
        <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
          <Field id="lifecycle-reason" label={`${m(archived ? "restoreReason" : "archiveReason")} *`}>
            <textarea id="lifecycle-reason" className={inputClass} rows={2} maxLength={500} value={reason}
              onChange={(e) => setReason(e.target.value)} />
          </Field>
          {error && <Notice kind="error" testId="lifecycle-error">{m(error)}</Notice>}
          {error === "errVersionConflict" && (
            <button type="button" className="self-start text-sm underline"
              onClick={() => { setOpen(false); setError(null); onReload(); }}>{m("loadLatest")}</button>
          )}
          <div className="flex gap-2">
            <button type="submit" data-testid="confirm-lifecycle" disabled={busy || !reason.trim()}
              className="rounded-md bg-[var(--pt-brand)] px-4 py-2 font-semibold text-[var(--pt-brand-ink)] disabled:opacity-40">
              {m(archived ? "restoreAsset" : "archiveAsset")}</button>
            <button type="button" className="rounded-md border border-[var(--pt-line)] px-4 py-2"
              onClick={() => { setOpen(false); setError(null); }}>{m("cancel")}</button>
          </div>
        </form>
      )}
    </section>
  );
}
