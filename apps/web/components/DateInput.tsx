"use client";

import { isoToDmy, maskDmy, parseDmy } from "@proptech/api-client";
import { useEffect, useState } from "react";

import { inputClass } from "./Field";

/**
 * A date box that reads and writes dd/mm/yyyy (WP-0051) while the value stays ISO (YYYY-MM-DD).
 * Native <input type="date"> shows the browser's own format, so it is not used. `onChange` gets the
 * ISO date, or "" while the box is empty or not yet a real date; `invalidText` shows under the box then.
 */
export function DateInput({ id, value, onChange, required, invalidText, testId }: {
  id: string; value: string; onChange: (iso: string) => void; required?: boolean; invalidText: string; testId?: string;
}) {
  const [text, setText] = useState(() => isoToDmy(value));
  // A value set from outside (deed OCR, reset) replaces what is in the box.
  useEffect(() => {
    if ((parseDmy(text) ?? "") !== value) setText(isoToDmy(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only react to the outside value
  }, [value]);
  const invalid = text.trim() !== "" && parseDmy(text) === null;
  return (
    <>
      <input id={id} data-testid={testId} className={inputClass} type="text" inputMode="numeric" autoComplete="off"
        placeholder="dd/mm/yyyy" maxLength={10} value={text} required={required}
        aria-invalid={invalid || undefined} aria-describedby={invalid ? `${id}-error` : undefined}
        onChange={(e) => {
          const next = maskDmy(e.target.value);
          setText(next);
          onChange(parseDmy(next) ?? "");
        }} />
      {invalid && <p id={`${id}-error`} className="text-xs text-[var(--pt-ink)]" role="alert">{invalidText}</p>}
    </>
  );
}
