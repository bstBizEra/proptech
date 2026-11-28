import type { MessageKey } from "@proptech/i18n";

import { Field, inputClass } from "@/components/Field";

/** Where a hand-captured listing came from: the social-media post link and a free-text note. */
export interface Source { url: string; note: string }

export const emptySource: Source = { url: "", note: "" };
export const sourceUrlValid = (s: Source) => !s.url.trim() || /^https?:\/\/\S+$/.test(s.url.trim());
export const sourcePayload = (s: Source) => ({ source_url: s.url.trim() || null, source_note: s.note.trim() || null });

export function SourceFields({ value, onChange, m }: { value: Source; onChange: (s: Source) => void; m: (k: MessageKey) => string }) {
  const bad = !sourceUrlValid(value);
  return (
    <div className="grid gap-3 md:grid-cols-2">
      <Field id="source-url" label={m("sourceUrl")} hint={bad ? m("errSourceUrl") : undefined}>
        <input id="source-url" type="url" inputMode="url" placeholder="https://www.facebook.com/…" className={inputClass}
          aria-invalid={bad} value={value.url} maxLength={500} onChange={(e) => onChange({ ...value, url: e.target.value })} />
      </Field>
      <Field id="source-note" label={m("sourceNote")}>
        <textarea id="source-note" rows={2} className={inputClass} value={value.note} maxLength={1000}
          onChange={(e) => onChange({ ...value, note: e.target.value })} />
      </Field>
    </div>
  );
}
