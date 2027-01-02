/** Plots typed or pasted from a spreadsheet (WP-0161): one per line, as number, area in m² and, if known, price. */
export type PlotLine = { number: string; area_sqm: string; price: string | null };

/** 1200, 1,200 or 350.000.000 as people write them here. 1.200 alone could mean either, so it is refused. */
function amount(raw: string): string | null {
  const v = raw.replace(/^(.*[^,]),$/, "$1");
  if (/^\d+(\.\d{1,2})?$/.test(v)) return v;
  if (/^\d{1,3}(,\d{3})+(\.\d{1,2})?$/.test(v)) return v.replaceAll(",", "");
  if (/^\d{1,3}(\.\d{3}){2,}$/.test(v)) return v.replaceAll(".", "");
  return null;
}

export function readPlotLines(text: string): { plots: PlotLine[]; unread: number[] } {
  const plots: PlotLine[] = [], unread: number[] = [];
  text.split(/\r?\n/).forEach((line, i) => {
    if (!line.trim()) return;
    const cells = (line.includes("\t") ? line.split("\t") : line.trim().split(/\s+/)).map((c) => c.trim());
    while (cells.at(-1) === "") cells.pop();
    const number = (cells[0] ?? "").replace(/,$/, ""), area = amount(cells[1] ?? ""), price = cells[2] ? amount(cells[2]) : null;
    if (!number || number.length > 20 || !area || Number(area) <= 0 || cells.length > 3 || (cells[2] && !(Number(price) > 0))) unread.push(i + 1);
    else plots.push({ number, area_sqm: area, price });
  });
  return { plots, unread };
}
