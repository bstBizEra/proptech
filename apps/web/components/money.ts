/** Money for display: LAK in whole kip, other currencies with cents. Stored figures keep 4 dp. */
export function money(value: string | number | null | undefined, currency: string): string {
  if (value === null || value === undefined || value === "") return "—";
  const digits = currency === "LAK" ? 0 : 2;
  return `${Number(value).toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits })} ${currency}`;
}
