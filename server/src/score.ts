import { loadKey, loadRecords, type KeyCase } from "./data.ts";
import type { Kind, PairResult, Rec, ScoreResult, SetId, Tally } from "./types.ts";

export const KINDS: Kind[] = ["person", "company"];
export const pairKey = (kind: Kind, a: string, b: string) => `${kind}:${[a, b].sort().join(":")}`;

/** Group ids per record (null matches nothing), plus optional review pairs and reasons by pairKey. */
export interface Answer {
  person: Map<string, string | null>;
  company: Map<string, string | null>;
  reviews?: Map<string, string>;
  reasons?: Map<string, string>;
}

const same = (x?: string | null, y?: string | null) => x != null && x === y;

function truthText(kind: Kind, x: string | null, y: string | null) {
  if (kind === "person") {
    if (same(x, y)) return "Really the same person";
    return x && y ? "Really two people" : "One of these records is not a person";
  }
  if (same(x, y)) return "Really the same company";
  return x && y ? "Really two companies" : "One of these records has no known company";
}

export function scoreAnswer(records: Rec[], key: KeyCase[], answer: Answer) {
  const truth = new Map(key.flatMap((c) => Object.entries(c.records)));
  const pairs: PairResult[] = [];
  const tallies = {} as Record<Kind, Tally>;
  for (const kind of KINDS) {
    const t: Tally = { right: 0, wrong: 0, missed: 0, review: 0, precision: null, recall: null };
    let matches = 0;
    records.forEach((a, i) => {
      for (const b of records.slice(i + 1)) {
        const x = truth.get(a.id)![kind];
        const y = truth.get(b.id)![kind];
        const isMatch = same(x, y);
        if (isMatch) matches++;
        const k = pairKey(kind, a.id, b.id);
        const merged = same(answer[kind].get(a.id), answer[kind].get(b.id));
        const outcome = merged ? (isMatch ? "right" : "wrong") : answer.reviews?.has(k) ? "review" : isMatch ? "missed" : null;
        if (!outcome) continue;
        t[outcome]++;
        const reason = (outcome === "review" ? answer.reviews : merged ? answer.reasons : undefined)?.get(k) ?? "";
        pairs.push({ a: a.id, b: b.id, kind, outcome, reason, truth: truthText(kind, x, y) });
      }
    });
    t.precision = t.right + t.wrong ? t.right / (t.right + t.wrong) : null;
    t.recall = matches ? t.right / matches : null;
    tallies[kind] = t;
  }
  return { ...tallies, pairs };
}

export function scoreSet(set: SetId, answer: Answer): ScoreResult {
  const records = loadRecords(set);
  const key = loadKey(set);
  return {
    set,
    ...scoreAnswer(records, key, answer),
    cases: key.map((c) => ({ title: c.title, tests: c.tests, records: Object.keys(c.records) })),
    records,
  };
}

export interface Row {
  record_id: string;
  person_id: string | null;
  company_id: string | null;
}

/** Message for the person who sent the rows, or null when there is exactly one row per record. */
export function checkRows(records: Rec[], rows: Row[]): string | null {
  const known = new Set(records.map((r) => r.id));
  const seen = new Set<string>();
  const unknown = new Set<string>();
  const repeated = new Set<string>();
  for (const { record_id: id } of rows) {
    if (!known.has(id)) unknown.add(id || "(blank)");
    else if (seen.has(id)) repeated.add(id);
    seen.add(id);
  }
  const missing = [...known].filter((id) => !seen.has(id));
  const say = (label: string, ids: Iterable<string>) => {
    const all = [...ids];
    if (!all.length) return "";
    const more = all.length > 10 ? ` and ${all.length - 10} more` : "";
    return `${label}: ${all.slice(0, 10).join(", ")}${more}.`;
  };
  return (
    [say("Missing records", missing), say("Records listed more than once", repeated), say("Records not in this set", unknown)]
      .filter(Boolean)
      .join(" ") || null
  );
}

export const rowsToAnswer = (rows: Row[]): Answer => ({
  person: new Map(rows.map((r) => [r.record_id, r.person_id?.trim() || null])),
  company: new Map(rows.map((r) => [r.record_id, r.company_id?.trim() || null])),
});
