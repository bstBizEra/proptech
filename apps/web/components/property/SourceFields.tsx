import { askingPriceValid, sourceUrlValid, type Source } from "@proptech/api-client";
import type { MessageKey } from "@proptech/i18n";

import { Field, inputClass } from "@/components/Field";

// The rules live in the shared client (WP-0084) so web and mobile cannot drift.
export { askingPriceValid, emptySource, sourcePayload, sourceUrlValid, type Source } from "@proptech/api-client";

export function SourceFields({ value, onChange, m }: { value: Source; onChange: (s: Source) => void; m: (k: MessageKey) => string }) {
  const bad = !sourceUrlValid(value);
  const badPrice = !askingPriceValid(value);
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
      {/* WP-0149: the post's total asking price, which a valuer can add to the market survey. */}
      {value.price !== undefined && (
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2">
          <Field id="asking-price" label={m("askingPrice")} hint={badPrice ? m("errAskingPrice") : undefined}>
            <input id="asking-price" inputMode="decimal" className={inputClass} aria-invalid={badPrice} value={value.price}
              onChange={(e) => onChange({ ...value, price: e.target.value.replace(/[,\s]/g, "") })} />
          </Field>
          <Field id="asking-currency" label={m("askingCurrency")}>
            <select id="asking-currency" className={inputClass} value={value.currency ?? "LAK"}
              onChange={(e) => onChange({ ...value, currency: e.target.value as Source["currency"] })}>
              {(["LAK", "USD", "THB"] as const).map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </Field>
        </div>
      )}
    </div>
  );
}
