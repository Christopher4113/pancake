// Prints the scores. Usage: npm run score -- practice fresh [--pairs]
import { MATCHERS } from "../src/match.ts";
import { scoreSet } from "../src/score.ts";
import { loadRecords, SETS } from "../src/data.ts";
import type { MatcherId, SetId, Tally } from "../src/types.ts";

const args = process.argv.slice(2);
const sets = args.filter((a): a is SetId => SETS.includes(a as SetId));
const pct = (n: number | null) => (n === null ? "-" : `${Math.round(n * 100)}%`);
const line = (t: Tally) => `right ${t.right}  wrong ${t.wrong}  missed ${t.missed}  review ${t.review}  precision ${pct(t.precision)}  recall ${pct(t.recall)}`;
for (const set of sets.length ? sets : SETS) {
  const records = loadRecords(set);
  const label = (id: string) => { const r = records.find((x) => x.id === id)!; return `${id} ${r.name ?? r.email ?? r.company}`; };
  for (const m of Object.keys(MATCHERS) as MatcherId[]) {
    const s = scoreSet(set, MATCHERS[m](records));
    console.log(`${set} / ${m}\n  person   ${line(s.person)}\n  company  ${line(s.company)}`);
    if (args.includes("--pairs") && m === "evidence") for (const p of s.pairs) if (p.outcome !== "right") console.log(`    ${p.kind} ${p.outcome}: ${label(p.a)} | ${label(p.b)} | ${p.reason} | ${p.truth}`);
  }
}
