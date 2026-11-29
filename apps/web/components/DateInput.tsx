"use client";

import { dateBoxValue, isoToDmy, maskDmy, parseDmy } from "@proptech/api-client";
import { useEffect, useState } from "react";

import { inputClass } from "./Field";

/**
 * A date box that reads and writes dd/mm/yyyy (WP-0051) while the value stays ISO (YYYY-MM-DD).
 * Native <input type="date"> shows the browser's own format, so it is not used. `onChange` gets the
 * ISO date, "" when empty, or the typed text when it is not a real date, so the API refuses the save
 * instead of storing a blank (WP-0058); `invalidText` shows under the box then.
 */
export function DateInput({ id, value, onChange, required, invalidText, testId }: {
  id: string; value: string; onChange: (iso: string) => void; required?: boolean; invalidText: string; testId?: string;
}) {
  const [text, setText] = useState(() => isoToDmy(value));
  // A value set from outside (deed OCR, reset) replaces what is in the box.
  useEffect(() => {
    if (dateBoxValue(text) !== value) setText(isoToDmy(value) || value);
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
          onChange(dateBoxValue(next));
        }} />
      {invalid && <p id={`${id}-error`} className="text-xs text-[var(--pt-ink)]" role="alert">{invalidText}</p>}
    </>
  );
}
