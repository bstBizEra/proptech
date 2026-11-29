/** An amount as shown to people: whole kip, two decimals for other currencies, "—" when there is none. */
export function money(value: string | number | null | undefined, currency: string): string {
  if (value === null || value === undefined || value === "") return "—";
  const digits = currency === "LAK" ? 0 : 2;
  return `${Number(value).toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits })} ${currency}`;
}
