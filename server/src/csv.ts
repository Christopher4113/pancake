import type { Row } from "./score.ts";
import type { Rec } from "./types.ts";

const COLUMNS: [string, keyof Rec][] = [
  ["record_id", "id"], ["source", "source"], ["name", "name"], ["email", "email"], ["company", "company"],
  ["domain", "domain"], ["title", "title"], ["linkedin", "linkedin"], ["previous_domain", "previousDomain"],
];

const quote = (v = "") => (/[",\r\n]/.test(v) ? `"${v.replaceAll('"', '""')}"` : v);

export const recordsToCsv = (records: Rec[]) =>
  [COLUMNS.map(([h]) => h), ...records.map((r) => COLUMNS.map(([, k]) => quote(r[k])))].map((l) => l.join(",")).join("\r\n") + "\r\n";

function parseTable(text: string, sep: string): string[][] {
  const rows: string[][] = [[]];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') cell += text[++i];
      else quoted = false;
    } else if (c === '"' && !cell) quoted = true;
    else if (c === sep || c === "\n") {
      rows.at(-1)!.push(cell.trim());
      cell = "";
      if (c === "\n") rows.push([]);
    } else cell += c;
  }
  if (quoted) throw new Error("A quoted value is never closed. Check the quotation marks in your file.");
  rows.at(-1)!.push(cell.trim());
  return rows.filter((r) => r.some(Boolean));
}

/** Reads the three answer columns. Other columns are ignored, so the downloaded file can be extended. */
export function parseAnswer(text: string): Row[] {
  const clean = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").trim();
  if (!clean) throw new Error("There is nothing to score yet. Drop a file or paste the rows.");
  // Rows copied out of a spreadsheet arrive separated by tabs.
  const sep = clean.split("\n", 1)[0]!.includes("\t") ? "\t" : ",";
  const [header = [], ...rows] = parseTable(clean, sep);
  const names = header.map((h) => h.toLowerCase());
  const at = ["record_id", "person_id", "company_id"].map((h) => names.indexOf(h));
  const missing = ["record_id", "person_id", "company_id"].filter((_, i) => at[i] === -1);
  if (missing.length) throw new Error(`The first line must name the columns. Missing: ${missing.join(", ")}.`);
  return rows.map((r) => ({ record_id: r[at[0]!] ?? "", person_id: r[at[1]!] || null, company_id: r[at[2]!] || null }));
}
