/**
 * Dates as BizProp+ shows and takes them: dd/mm/yyyy everywhere (WP-0051), in Lao and English.
 * The API keeps ISO 8601 (YYYY-MM-DD for dates, full timestamps for events); only people see dd/mm/yyyy.
 */

const LAO_DIGITS = "໐໑໒໓໔໕໖໗໘໙";

/** Lao digits (໐–໙) to ASCII, so typed or printed Lao numbers parse. */
export function asciiDigits(text: string): string {
  return text.replace(/[໐-໙]/g, (d) => String(LAO_DIGITS.indexOf(d)));
}

const pad = (n: number) => String(n).padStart(2, "0");
const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

/** "2026-03-07" or a timestamp → "07/03/2026"; nothing → "—". Date-only values never shift by time zone. */
export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const m = DATE_ONLY.exec(iso);
  if (m) return `${m[3]}/${m[2]}/${m[1]}`;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
}

/** A timestamp → "07/03/2026 14:05" in the device's time zone, 24-hour clock. */
export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** What a person typed (d/m/yyyy, with / - . or spaces, Lao digits allowed) → "YYYY-MM-DD", or null if it is not a real date. */
export function parseDmy(text: string): string | null {
  const m = /^\s*(\d{1,2})\s*[/.\- ]\s*(\d{1,2})\s*[/.\- ]\s*(\d{4})\s*$/.exec(asciiDigits(text));
  if (!m) return null;
  const [day, month, year] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (year < 1900 || year > 2200 || month < 1 || month > 12 || day < 1) return null;
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  if (day > last) return null;
  return `${year}-${pad(month)}-${pad(day)}`;
}

/**
 * What a dd/mm/yyyy box hands its form: the ISO date, "" when the box is empty, or the text as typed when
 * it is not a real date. The API refuses such text, so a mistyped date stops the save instead of being
 * stored as blank (WP-0058).
 */
export function dateBoxValue(text: string): string {
  return parseDmy(text) ?? text.trim();
}

/** "2026-03-07" → "07/03/2026" for an input box; anything else → "". */
export function isoToDmy(iso: string | null | undefined): string {
  const m = iso ? DATE_ONLY.exec(iso) : null;
  return m ? `${m[3]}/${m[2]}/${m[1]}` : "";
}

/**
 * Typing help for a dd/mm/yyyy box: keeps digits, adds the slashes after day and month.
 * "0703" → "07/03", "07032026" → "07/03/2026". Text that already has separators is left alone.
 */
export function maskDmy(text: string): string {
  const t = asciiDigits(text);
  // Short forms the person typed themselves ("7/3/2026", "07/3/2026") stay as typed; anything else is
  // re-flowed from its digits, so typing "31022019" key by key ends as "31/02/2019".
  const parts = t.split(/[/.\- ]/);
  if (parts.length > 1 && (parts[0]!.length < 2 || (parts.length > 2 && parts[1]!.length < 2))) return t.slice(0, 10);
  const d = t.replace(/\D/g, "").slice(0, 8);
  if (d.length <= 2) return d;
  if (d.length <= 4) return `${d.slice(0, 2)}/${d.slice(2)}`;
  return `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}`;
}
