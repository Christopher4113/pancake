import { expect, it } from "vitest";
import { loadRecords } from "../src/data.ts";
import { MATCHERS } from "../src/match.ts";
import { scoreSet } from "../src/score.ts";
import type { MatcherId, Rec } from "../src/types.ts";

const run = (...records: Omit<Rec, "id" | "source">[]) => {
  const full = records.map((r, i): Rec => ({ id: String(i + 1), source: "hubspot", ...r }));
  const a = MATCHERS.evidence(full);
  return {
    same: (x: number, y: number) => a.person.get(String(x)) === a.person.get(String(y)),
    company: (x: number, y: number) => a.company.get(String(x)) != null && a.company.get(String(x)) === a.company.get(String(y)),
    review: (x: number, y: number, kind = "person") => a.reviews!.has(`${kind}:${x}:${y}`),
  };
};
const d = { domain: "a.example" };

it("beats the email baseline on wrong merges in Practice", () => {
  const wrong = (m: MatcherId) => {
    const s = scoreSet("practice", MATCHERS[m](loadRecords("practice")));
    return s.person.wrong + s.company.wrong;
  };
  expect(wrong("email")).toBeGreaterThan(0);
  expect(wrong("evidence")).toBeLessThan(wrong("email"));
});

it.each(["practice", "fresh", "holdout"] as const)("gives the same answer whatever the order of %s", (set) => {
  const records = loadRecords(set);
  const sorted = (rs: Rec[]) => scoreSet(set, MATCHERS.evidence(rs)).pairs;
  const base = sorted(records);
  let seed = 7;
  for (let n = 0; n < 40; n++) {
    const shuffled = records.map((r) => [(seed = (seed * 48271) % 2147483647), r] as const).sort((a, b) => a[0] - b[0]).map(([, r]) => r);
    expect(sorted(shuffled)).toEqual(base);
  }
});

it("never joins two LinkedIn profiles through a third record", () => {
  const r = run({ name: "Will Gray", email: "w@a.example", linkedin: "x" }, { email: "w@a.example" }, { name: "Will Gray", email: "w@a.example", linkedin: "y" });
  expect([r.same(1, 2), r.same(2, 3), r.same(1, 3)]).toEqual([false, false, false]);
  expect([r.review(1, 2), r.review(2, 3), r.review(1, 3)]).toEqual([true, true, false]);
});

it("does not treat a shared inbox as a person", () => {
  const r = run({ name: "Ana Ruiz", email: "billing@a.example" }, { name: "Tom Becker", email: "billing@a.example" }, { email: "Billing+x@a.example" });
  expect([r.same(1, 2), r.same(1, 3), r.review(1, 2)]).toEqual([false, false, false]);
});

it("sends one email under two names, and one name under two emails, to review", () => {
  const r = run({ name: "Al Fox", email: "a@a.example" }, { name: "Bo Lee", email: "a@a.example" }, { name: "Cy Orr", email: "c@a.example" }, { name: "Cy Orr", email: "c2@a.example" });
  expect([r.review(1, 2), r.review(3, 4)]).toEqual([true, true]);
  expect([r.same(1, 2), r.same(3, 4)]).toEqual([false, false]);
});

it("reads surname-first, Cyrillic and address names, and only reviews a surname slip", () => {
  expect(run({ name: "Okafor, Chidi", ...d }, { name: "Chidi Okafor", ...d }).same(1, 2)).toBe(true);
  expect(run({ name: "Сергей Иванов", ...d }, { name: "Sergei Ivanov", ...d }).same(1, 2)).toBe(true);
  expect(run({ email: "jo.reed@a.example" }, { name: "Jo Reed", ...d }).same(1, 2)).toBe(true);
  const slip = run({ name: "Eva Lindgren", ...d }, { name: "Eva Lindgern", ...d });
  expect([slip.same(1, 2), slip.review(1, 2)]).toEqual([false, true]);
  const twins = run({ name: "Marta Keller", ...d }, { name: "Maria Keller", ...d });
  expect([twins.same(1, 2), twins.review(1, 2)]).toEqual([false, false]);
});

it("never uses a mail provider as a company, and needs one known company for a bare name", () => {
  expect(run({ email: "a@gmail.com" }, { email: "b@gmail.com" }).company(1, 2)).toBe(false);
  expect(run({ company: "Oak", ...d }, { company: "Oak Ltd" }).company(1, 2)).toBe(true);
  const two = run({ company: "Oak", ...d }, { company: "Oak Ltd" }, { company: "Oak", domain: "b.example" });
  expect([two.company(1, 2), two.review(1, 2, "company"), two.review(2, 3, "company")]).toEqual([false, true, true]);
});
