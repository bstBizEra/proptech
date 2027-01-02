"use client";

import { type ConfirmedLocation } from "@proptech/api-client";
import { displayName, t, type Lang, type MessageKey } from "@proptech/i18n";
import { useCallback, useEffect, useState } from "react";

import { bff, errorKey, type ErrorKey } from "./bff";
import { Field, inputClass } from "./Field";
import { LocationPicker } from "./LocationPicker";
import { PointMap } from "./PointMap";
import { type Address } from "./orgTypes";

/**
 * An address card with a "set address" flow: free-text line plus the location picker, saved with PUT
 * `putPath`. Used for a company's registered address and a person's home address (WP-0072).
 * The page shows the outcome through `onResult` so it keeps its own message area.
 */
export function AddressCard({ lang, title, address, putPath, testId, disabled, onResult }: {
  lang: Lang; title: MessageKey; address: Address | null; putPath: string; testId: string; disabled?: boolean;
  onResult: (ok: boolean, error?: ErrorKey) => void | Promise<void>;
}) {
  const m = (k: MessageKey) => t(lang, k);
  const [picking, setPicking] = useState(false);
  const [line, setLine] = useState(address?.address_line ?? "");
  useEffect(() => setLine(address?.address_line ?? ""), [address]);
  const name = (u: { name_lo: string | null; name_en: string | null }) => displayName(u, lang).text;

  const save = useCallback(async (loc: ConfirmedLocation) => {
    const r = await bff(putPath, { method: "PUT", body: {
      province_id: loc.province_id, district_id: loc.district_id, village_id: loc.village_id,
      village_missing_reason: loc.village_missing_reason, address_line: line || null,
      point: loc.point, point_source: loc.point_source,
    } });
    if (r.ok) setPicking(false);
    await onResult(r.ok, r.ok ? undefined : errorKey(r.status, r.data));
  }, [putPath, line, onResult]);

  const headingId = `${testId}-h`;
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3 rounded-lg border border-[var(--pt-line)] bg-[var(--pt-surface)] p-4">
      <h2 id={headingId} className="font-semibold">{m(title)}</h2>
      {address ? (
        <p data-testid={testId}>
          {address.address_line ? `${address.address_line}, ` : ""}
          {address.village ? `${name(address.village)}, ` : ""}{name(address.district)}, {name(address.province)}
        </p>
      ) : <p className="text-[var(--pt-muted)]">{m("noAddress")}</p>}
      {/* The saved point stays in view beside the form; the picker replaces it while editing. */}
      {address?.point && !picking && (
        <PointMap point={address.point} provinceId={address.province.id} districtId={address.district.id}
          label={m(title)} heightClass="h-[40vh] min-h-[220px] max-h-[420px]" />
      )}
      {!picking ? (
        <button type="button" disabled={disabled} onClick={() => setPicking(true)} data-testid={`${testId}-set`}
          className="self-start rounded-md border border-[var(--pt-brand)] px-3 py-1.5 text-[var(--pt-brand)] disabled:opacity-40">
          {m("setAddress")}
        </button>
      ) : (
        <>
          <Field id={`${testId}-line`} label={m("addressLine")}>
            <input id={`${testId}-line`} className={inputClass} value={line} onChange={(e) => setLine(e.target.value)} />
          </Field>
          <LocationPicker embedded saved={address} onConfirm={save} />
        </>
      )}
    </section>
  );
}
