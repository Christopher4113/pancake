import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseAnswer, recordsToCsv } from "../src/csv.ts";
import { loadKey, loadRecords, SETS } from "../src/data.ts";
import { checkRows, rowsToAnswer, scoreSet, type Row } from "../src/score.ts";

const ready = SETS.filter((s) => existsSync(new URL(`../data/${s}.key.json`, import.meta.url)));
const keyRows = (set: (typeof SETS)[number]): Row[] =>
  loadKey(set).flatMap((c) => Object.entries(c.records).map(([record_id, t]) => ({ record_id, person_id: t.person, company_id: t.company })));

describe.each(ready)("%s", (set) => {
  const records = loadRecords(set);

  it("gives the answer key full marks", () => {
    const r = scoreSet(set, rowsToAnswer(keyRows(set)));
    for (const t of [r.person, r.company]) expect(t).toMatchObject({ wrong: 0, missed: 0, review: 0, precision: 1, recall: 1 });
  });

  it("scores merging everyone badly", () => {
    const r = scoreSet(set, rowsToAnswer(records.map((x) => ({ record_id: x.id, person_id: "1", company_id: "1" }))));
    expect(r.person.recall).toBe(1);
    expect(r.person.precision).toBeLessThan(0.1);
  });

  it("shows no precision when nothing was merged", () => {
    const r = scoreSet(set, rowsToAnswer(records.map((x) => ({ record_id: x.id, person_id: null, company_id: null }))));
    expect(r.person).toMatchObject({ right: 0, wrong: 0, precision: null, recall: 0 });
  });

  it("has one key entry per record and only reserved domains", () => {
    expect(checkRows(records, keyRows(set))).toBeNull();
    for (const r of records) {
      expect(r.id).toMatch(/^\d+$/);
      for (const d of [r.domain, r.previousDomain, r.email?.split("@")[1]]) if (d) expect(d.toLowerCase()).toMatch(/\.(example|test)$/);
    }
  });

  it("round-trips the download with two added columns, and the download has no answers", () => {
    const csv = recordsToCsv(records);
    expect(csv.split("\r\n")[0]).toBe("record_id,source,name,email,company,domain,title,linkedin,previous_domain");
    for (const c of loadKey(set)) expect(csv).not.toContain(c.tests);
    const key = new Map(keyRows(set).map((r) => [r.record_id, r]));
    const [head, ...lines] = csv.trim().split("\r\n");
    const extended = [`${head},person_id,company_id`, ...lines.map((l) => {
      const k = key.get(l.split(",")[0]!)!;
      return `${l},${k.person_id ?? ""},${k.company_id ?? ""}`;
    })].join("\r\n");
    const rows = parseAnswer(extended);
    expect(checkRows(records, rows)).toBeNull();
    expect(scoreSet(set, rowsToAnswer(rows)).person.recall).toBe(1);
  });
});

it("names unknown, repeated and missing records", () => {
  const records = loadRecords("practice");
  const rows = records.slice(1).map((r) => ({ record_id: r.id, person_id: "1", company_id: "1" }));
  const message = checkRows(records, [...rows, rows[0]!, { ...rows[0]!, record_id: "999" }]);
  expect(message).toBe(`Missing records: ${records[0]!.id}. Records listed more than once: ${rows[0]!.record_id}. Records not in this set: 999.`);
});

it("reads quotes, tabs, a byte order mark and mixed-case headers, and explains bad files", () => {
  expect(parseAnswer('\uFEFFRecord_ID,person_id,company_id\r\n1,"a, ""b""",\r\n')).toEqual([{ record_id: "1", person_id: 'a, "b"', company_id: null }]);
  expect(parseAnswer("record_id\tperson_id\tcompany_id\n1\tx\ty")).toEqual([{ record_id: "1", person_id: "x", company_id: "y" }]);
  expect(() => parseAnswer("record_id,person_id\n1,2")).toThrow("Missing: company_id");
  expect(() => parseAnswer("  ")).toThrow("nothing to score");
});
