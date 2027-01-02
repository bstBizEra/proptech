"use client";

import { t, type Lang, type MessageKey } from "@proptech/i18n";
import { useEffect, useRef, useState } from "react";

/** A button for an append-only decision (reject, revoke, retire, level change): the first press asks,
 *  in place, whether to record it; only "Yes, record it" acts (WP-0116, critique UI-05). */
export function ConfirmAction({ label, onConfirm, disabled, className, lang, testId, ask = "confirmDecision", yesLabel = "confirmDecisionYes" }: {
  label: string; onConfirm: () => void; disabled?: boolean; className: string; lang: Lang; testId?: string; ask?: MessageKey; yesLabel?: MessageKey;
}) {
  const [asking, setAsking] = useState(false);
  const yes = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (asking) yes.current?.focus(); }, [asking]);
  if (!asking) return <button type="button" className={className} disabled={disabled} data-testid={testId}
    onClick={() => setAsking(true)}>{label}</button>;
  return (
    <div role="group" aria-label={label} data-testid={testId && `${testId}-confirm`}
      className="flex basis-full flex-wrap items-center gap-2 rounded-md bg-[var(--pt-warn-bg)] p-3 text-sm">
      <p className="basis-full">{label}: {t(lang, ask)}</p>
      <button type="button" ref={yes} disabled={disabled} className={className}
        onClick={() => { setAsking(false); onConfirm(); }}>{t(lang, yesLabel)}</button>
      <button type="button" className="rounded-md border border-[var(--pt-line)] bg-[var(--pt-surface)] px-3 py-1.5"
        onClick={() => setAsking(false)}>{t(lang, "cancel")}</button>
    </div>
  );
}
