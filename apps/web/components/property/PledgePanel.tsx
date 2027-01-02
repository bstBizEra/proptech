"use client";

import { formatDate, type Pledge } from "@proptech/api-client";
import { t, type Lang, type MessageKey } from "@proptech/i18n";
import { useCallback, useEffect, useState } from "react";

import { bff, errorKey, type ErrorKey } from "@/components/bff";
import { ConfirmAction } from "@/components/ConfirmAction";
import { Field, inputClass, Notice } from "@/components/Field";
import { secondaryAction } from "@/components/WorkspaceShell";

/** WP-0162: loans the owner says this property secures. Their own record: no amount, no registration, no credit advice. */
export function PledgePanel({ assetId, lang, readOnly }: { assetId: string; lang: Lang; readOnly: boolean }) {
  const m = (k: MessageKey) => t(lang, k);
  const path = `assets/${assetId}/pledges`;
  const [loans, setLoans] = useState<Pledge[] | null>(null);
  const [error, setError] = useState<ErrorKey | null>(null);
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [lender, setLender] = useState("");
  const [from, setFrom] = useState("");
  const [due, setDue] = useState("");

  const load = useCallback(async () => {
    const r = await bff<Pledge[]>(path);
    if (r.ok) setLoans(r.data); else setError(errorKey(r.status, r.data));
  }, [path]);
  useEffect(() => { void load(); }, [load]);

  const add = async () => {
    setBusy(true); setError(null);
    const r = await bff(path, { method: "POST", body: { lender, pledged_on: from, due_on: due || null } });
    setBusy(false);
    if (!r.ok) { setError(errorKey(r.status, r.data)); return; }
    setLender(""); setFrom(""); setDue(""); setAdding(false);
    await load();
  };
  const remove = async (id: string) => {
    setError(null);
    const r = await bff(`${path}/${id}`, { method: "DELETE" });
    if (!r.ok) setError(errorKey(r.status, r.data));
    await load();
  };

  return (
    <section aria-labelledby="pledge-h" className="flex flex-col gap-3 rounded-lg border border-[var(--pt-line)] bg-[var(--pt-surface)] p-4"
      data-testid="pledge-panel">
      <h2 id="pledge-h" className="font-semibold">{m("pledgeTitle")}</h2>
      <p className="text-sm text-[var(--pt-muted)]">{m("pledgeHint")}</p>
      {error && <Notice kind="error" testId="pledge-error">{m(error)}</Notice>}
      {loans?.length === 0 && <p className="text-sm" data-testid="pledge-none">{m("pledgeNone")}</p>}
      <ul className="flex flex-col divide-y divide-[var(--pt-line)] text-sm" data-testid="pledge-list">
        {loans?.map((l) => (
          <li key={l.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <span className="min-w-0 break-words"><strong>{l.lender}</strong>
              <span className="block text-[var(--pt-muted)]">{formatDate(l.pledged_on)}{l.due_on && ` – ${formatDate(l.due_on)}`}</span></span>
            {!readOnly && <ConfirmAction label={m("pledgeRemove")} className={secondaryAction} lang={lang} testId="pledge-remove"
              ask="pledgeRemoveAsk" yesLabel="pledgeRemoveYes" onConfirm={() => void remove(l.id)} />}
          </li>
        ))}
      </ul>
      {!readOnly && !adding && <button type="button" className={`${secondaryAction} self-start`} data-testid="pledge-add" onClick={() => setAdding(true)}>
        {m("pledgeAdd")}</button>}
      {!readOnly && adding && (
        <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); void add(); }}>
          <Field id="pledge-lender" label={m("pledgeLender")}>
            <input id="pledge-lender" className={inputClass} required maxLength={120} value={lender} onChange={(e) => setLender(e.target.value)} />
          </Field>
          <Field id="pledge-from" label={m("pledgeFrom")}>
            <input id="pledge-from" type="date" className={inputClass} required value={from} onChange={(e) => setFrom(e.target.value)} />
          </Field>
          <Field id="pledge-due" label={m("pledgeDue")}>
            <input id="pledge-due" type="date" className={inputClass} min={from || undefined} value={due} onChange={(e) => setDue(e.target.value)} />
          </Field>
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={busy} data-testid="pledge-save"
              className="rounded-md bg-[var(--pt-brand)] px-3 py-2 font-semibold text-[var(--pt-brand-ink)] disabled:opacity-40">{m("save")}</button>
            <button type="button" className={secondaryAction} onClick={() => setAdding(false)}>{m("cancel")}</button>
          </div>
        </form>
      )}
    </section>
  );
}
