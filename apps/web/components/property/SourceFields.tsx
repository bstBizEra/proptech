import { sourceUrlValid, type Source } from "@proptech/api-client";
import type { MessageKey } from "@proptech/i18n";

import { Field, inputClass } from "@/components/Field";

// The rules live in the shared client (WP-0084) so web and mobile cannot drift.
export { emptySource, sourcePayload, sourceUrlValid, type Source } from "@proptech/api-client";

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
