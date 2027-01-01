import type { ReactNode } from "react";
import { useQueries, useQuery } from "@tanstack/react-query";
import { getRouteApi, type SearchSchemaInput } from "@tanstack/react-router";
import { Result, total } from "../components/result.tsx";
import { ErrorNote, PageTitle, Select } from "../components/ui.tsx";
import { MATCHER_NAMES, runQuery, SET_NAMES, setsQuery, type MatcherId, type SetId } from "../lib/api.ts";

export const SET_IDS = Object.keys(SET_NAMES) as SetId[];
const MATCHER_IDS = Object.keys(MATCHER_NAMES) as MatcherId[];
const ABOUT: Record<SetId, string> = {
  practice: "Used to build the matcher.",
  fresh: "Unseen on the first run, then used to fix the matcher.",
  holdout: "Scored once and never used for tuning.",
};

export const testSearch = (s: { set?: string; matcher?: string } & SearchSchemaInput): { set: SetId; matcher: MatcherId } => ({
  set: SET_IDS.find((x) => x === s.set) ?? "practice",
  matcher: MATCHER_IDS.find((x) => x === s.matcher) ?? "evidence",
});

export function TestPage(): ReactNode {
  const route = getRouteApi("/app/test");
  const { set, matcher } = route.useSearch();
  const navigate = route.useNavigate();
  const sets = useQuery(setsQuery);
  const runs = useQueries({ queries: MATCHER_IDS.map((m) => runQuery(set, m)) });
  const current = runs[MATCHER_IDS.indexOf(matcher)]!;
  const count = (id: SetId) => sets.data?.find((s) => s.id === id)?.cases;

  return (
    <>
      <PageTitle title="Matching test" />
      <div className="flex flex-col gap-3 sm:flex-row">
        <Select label="Records" value={set} onChange={(v) => navigate({ search: { set: v, matcher } })}
          options={SET_IDS.map((id) => ({ value: id, label: `${SET_NAMES[id]}${count(id) ? ` (${count(id)} cases)` : ""}` }))} />
        <Select label="Matcher" value={matcher} onChange={(v) => navigate({ search: { set, matcher: v } })}
          options={MATCHER_IDS.map((id) => ({ value: id, label: MATCHER_NAMES[id] }))} />
      </div>
      <p className="caption mt-2 mb-8">{ABOUT[set]}</p>

      {current.isPending && <p className="text-muted-foreground">Running the test…</p>}
      {current.error && <ErrorNote>{current.error.message}</ErrorNote>}
      {current.data && (
        <Result key={`${set}-${matcher}`} result={current.data}>
          <table className="w-full text-left sm:max-w-xl">
            <caption className="small-label pb-2 text-left">All three matchers on this set</caption>
            <thead>
              <tr className="caption border-b border-border">
                <th scope="col" className="py-2 font-medium">Matcher</th>
                <th scope="col" className="py-2 pl-3 text-right font-medium">Wrong merges</th>
                <th scope="col" className="py-2 pl-3 text-right font-medium">Missed</th>
                <th scope="col" className="py-2 pl-3 text-right font-medium">Review</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {MATCHER_IDS.map((m, i) => (
                <tr key={m} className="border-b border-border" aria-current={m === matcher || undefined}>
                  <th scope="row" className={`py-2.5 ${m === matcher ? "font-semibold" : "font-normal"}`}>{MATCHER_NAMES[m]}</th>
                  {(["wrong", "missed", "review"] as const).map((o) => <td key={o} className="py-2.5 pl-3 text-right">{runs[i]?.data ? total(runs[i].data, o) : "–"}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </Result>
      )}
    </>
  );
}
