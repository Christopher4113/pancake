import { useMemo, useState, type ReactNode } from "react";
import { SOURCE_NAMES, type Outcome, type PairResult, type Rec, type ScoreResult, type Tally } from "../lib/api.ts";
import { Badge, Card, type Tone } from "./ui.tsx";

// Worst first. Case badges and the order of the list both follow this.
const OUTCOMES: { id: Outcome; label: string; tile: string; tone: Tone; none: string }[] = [
  { id: "wrong", label: "Wrong merge", tile: "Wrong merges", tone: "bad", none: "No wrong merges." },
  { id: "missed", label: "Missed", tile: "Missed", tone: "warn", none: "No missed matches." },
  { id: "review", label: "Sent to review", tile: "Sent to review", tone: "info", none: "Nothing was sent to review." },
  { id: "right", label: "Right", tile: "Right merges", tone: "good", none: "No right merges." },
];
const outcome = (id: Outcome) => OUTCOMES.find((o) => o.id === id)!;
export const total = (r: ScoreResult, o: Outcome) => r.person[o] + r.company[o];

export function headline(r: ScoreResult) {
  const wrong = total(r, "wrong");
  const missed = total(r, "missed");
  if (wrong) return `${wrong} wrong ${wrong === 1 ? "merge" : "merges"}`;
  if (missed) return `No wrong merges, ${missed} missed ${missed === 1 ? "match" : "matches"}`;
  return "No wrong merges and nothing missed";
}

const percent = (n: number | null) => (n === null ? "–" : `${Math.round(n * 100)}%`);
const nameOf = (r: Rec) => r.name ?? r.email ?? r.company ?? `Record ${r.id}`;
const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/** One scored set. `noReview` hides review, for answers in a format that has no way to ask for one. */
export function Result({ result, noReview, children }: { result: ScoreResult; noReview?: boolean; children?: ReactNode }) {
  const [filter, setFilter] = useState<Outcome | "all">("all");
  const shown = OUTCOMES.filter((o) => !(noReview && o.id === "review"));
  const records = useMemo(() => new Map(result.records.map((r) => [r.id, r])), [result]);
  const caseOf = useMemo(() => new Map(result.cases.flatMap((c) => c.records.map((id) => [id, c.title]))), [result]);
  const pairs = useMemo(() => OUTCOMES.flatMap((o) => result.pairs.filter((p) => p.outcome === o.id)), [result]);
  const cases = result.cases
    .map((c) => ({ ...c, pairs: pairs.filter((p) => c.records.includes(p.a) || c.records.includes(p.b)) }))
    .filter((c) => filter === "all" || c.pairs.some((p) => p.outcome === filter));
  const split = (pick: (t: Tally) => ReactNode) => <>People {pick(result.person)}, companies {pick(result.company)}</>;

  return (
    <div className="space-y-6">
      <h2 aria-live="polite" className="text-[24px] leading-tight font-bold tracking-[-.02em]">{headline(result)}</h2>

      <div>
        <dl className={`grid grid-cols-2 gap-3 ${noReview ? "sm:grid-cols-3" : "lg:grid-cols-4"}`}>
          {shown.map((o) => (
            <div key={o.id} className="rounded-xl border border-border bg-card p-4">
              <dt className="small-label">{o.tile}</dt>
              <dd>
                <span className="mt-1 block font-heading text-[28px] leading-9 font-bold tabular-nums">{total(result, o.id)}</span>
                <span className="caption">{split((t) => t[o.id])}</span>
              </dd>
            </div>
          ))}
        </dl>
        <div className="caption mt-3 space-y-0.5">
          <p>Precision (right merges out of all merges): {split((t) => percent(t.precision))}.</p>
          <p>Recall (right merges out of all true matches): {split((t) => percent(t.recall))}.</p>
          <p>Every pair of records is scored, so one bad join in a big group can count more than once.</p>
        </div>
      </div>

      {children}

      <div role="group" aria-label="Show cases with" className="flex flex-wrap gap-2">
        {[{ id: "all" as const, label: "All" }, ...shown].map((o) => (
          <button key={o.id} type="button" aria-pressed={filter === o.id} onClick={() => setFilter(o.id)}
            className="rounded-full border border-border px-3 py-1.5 text-[12px] leading-4 font-medium text-muted-foreground hover:bg-accent aria-pressed:border-foreground aria-pressed:bg-foreground aria-pressed:text-background">
            {o.label} <span className="tabular-nums">{o.id === "all" ? pairs.length : total(result, o.id)}</span>
          </button>
        ))}
      </div>

      {cases.length === 0 && filter !== "all" && <p className="text-muted-foreground">{outcome(filter).none}</p>}
      <div className="space-y-4">
        {cases.map((c) => (
          <CaseCard key={c.title} {...c} pairs={c.pairs.filter((p) => filter === "all" || p.outcome === filter)} status={c.pairs[0]?.outcome} records={records} caseOf={caseOf} />
        ))}
      </div>
    </div>
  );
}

interface CaseProps {
  title: string;
  tests: string;
  status?: Outcome;
  pairs: PairResult[];
  records: Map<string, Rec>;
  caseOf: Map<string, string>;
}

function CaseCard({ title, tests, status, pairs, records, caseOf }: CaseProps) {
  const own = [...caseOf].filter(([, t]) => t === title).map(([id]) => records.get(id)!);
  const { label, tone } = status ? outcome(status) : { label: "Kept apart, rightly", tone: "good" as const };
  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <h3 className="text-[17px] leading-6 font-bold">{title}</h3>
        <Badge tone={tone}>{label}</Badge>
      </div>
      <p className="mt-1 text-muted-foreground">{tests}</p>
      <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {own.map((r) => <RecordCard key={r.id} record={r} />)}
      </ul>
      <h4 className="small-label mt-5">What the matcher did</h4>
      {pairs.length === 0 && <p className="mt-2">It kept every record here apart, which is right.</p>}
      <ul className="mt-1 divide-y divide-border">
        {pairs.map((p) => <Decision key={`${p.kind}${p.a}-${p.b}`} pair={p} here={title} records={records} caseOf={caseOf} />)}
      </ul>
    </Card>
  );
}

const FIELDS: [keyof Rec, string][] = [["email", "Email"], ["company", "Company"], ["domain", "Domain"], ["title", "Title"], ["linkedin", "LinkedIn"], ["previousDomain", "Last employer"]];

function RecordCard({ record: r }: { record: Rec }) {
  return (
    <li className="min-w-0 rounded-lg border border-border bg-background p-3">
      <p className="small-label">{SOURCE_NAMES[r.source]}</p>
      {r.name && <p className="mt-1 font-semibold break-words">{r.name}</p>}
      <dl className="mt-1 space-y-1">
        {FIELDS.map(([k, label]) => r[k] && (
          <div key={k} className="caption">
            <dt className="inline">{label}: </dt>
            <dd className="inline break-words text-foreground [overflow-wrap:anywhere]">{r[k]}</dd>
          </div>
        ))}
      </dl>
    </li>
  );
}

function Decision({ pair: p, here, records, caseOf }: { pair: PairResult; here: string; records: Map<string, Rec>; caseOf: Map<string, string> }) {
  const [a, b] = [records.get(p.a)!, records.get(p.b)!];
  const who = p.kind === "person" ? `${nameOf(a)} and ${nameOf(b)}` : `${a.company ?? nameOf(a)} and ${b.company ?? nameOf(b)}`;
  const main = p.outcome === "review" ? `Sent to review: ${/^(LinkedIn)/.test(p.reason) ? p.reason : lowerFirst(p.reason)}` : `${p.outcome === "missed" ? "Kept apart" : "Merged"}: ${who}`;
  const from = `${SOURCE_NAMES[a.source]} and ${SOURCE_NAMES[b.source]}`;
  const detail = p.outcome === "review" ? `${who} (${from})` : [`${from} records`, p.reason].filter(Boolean).join(". ");
  const elsewhere = [a, b].find((r) => caseOf.get(r.id) !== here);
  const { label, tone } = outcome(p.outcome);
  return (
    <li className="flex flex-col gap-1.5 py-2.5 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
      <div className="min-w-0 [overflow-wrap:anywhere]">
        <p className="font-medium"><span className="text-muted-foreground">{p.kind === "person" ? "Person" : "Company"}</span> · {main}</p>
        <p className="caption">{detail}</p>
        {elsewhere && <p className="caption">{nameOf(elsewhere)} is in the case “{caseOf.get(elsewhere.id)}”.</p>}
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        {p.outcome !== "right" && <span className="font-medium">{p.truth}</span>}
        <Badge tone={tone}>{label}</Badge>
      </div>
    </li>
  );
}
