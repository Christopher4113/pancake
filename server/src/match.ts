import { companyName, looksLikeBranches, nameFromEmail, namesFit, parseName, surnameSlip, type Name } from "./names.ts";
import { pairKey, type Answer } from "./score.ts";
import type { Kind, MatcherId, Rec } from "./types.ts";

// gmail.example stands in for gmail.com, because the test data may only use reserved domains.
const FREE_MAIL = new Set(["gmail.com", "googlemail.com", "gmail.example", "outlook.com", "hotmail.com", "yahoo.com", "icloud.com", "proton.me"]);
const GMAIL = new Set(["gmail.com", "googlemail.com", "gmail.example"]);
const SHARED_INBOX = /^(accounts|accounting|admin|ap|billing|contact|finance|hello|help|info|invoices|office|payments|sales|support|team)$/;

const emailDomain = (r: Rec) => r.email?.trim().toLowerCase().split("@")[1];

function cleanEmail(r: Rec) {
  let [local = "", domain] = (r.email ?? "").trim().toLowerCase().split("@");
  if (!domain) return null;
  local = local.replace(/\+.*$/, "");
  return { address: `${GMAIL.has(domain) ? local.replaceAll(".", "") : local}@${domain}`, shared: SHARED_INBOX.test(local) };
}

const workDomain = (d?: string) => {
  const clean = d?.trim().toLowerCase();
  return clean && !FREE_MAIL.has(clean) ? clean : undefined;
};

/** The company a record is about: its own domain first, then the email's. */
const companyDomain = (r: Rec) => workDomain(r.domain) ?? workDomain(emailDomain(r));

const groupBy = (records: Rec[], id: (r: Rec) => string | undefined | null) => new Map(records.map((r) => [r.id, id(r) || null]));

const emailOnly = (records: Rec[]): Answer => ({
  person: groupBy(records, (r) => r.email?.trim().toLowerCase()),
  company: groupBy(records, emailDomain),
  reasons: reasonsFor(records, () => "Same email address", () => "Same email domain"),
});

const nameAndCompany = (records: Rec[]): Answer => ({
  person: groupBy(records, (r) => r.name && r.company && `${r.name.trim().toLowerCase()}|${companyName(r.company)}`),
  company: groupBy(records, (r) => companyName(r.company)),
  reasons: reasonsFor(records, () => "Same name and company name", () => "Same company name"),
});

function reasonsFor(records: Rec[], person: (a: Rec, b: Rec) => string, company: (a: Rec, b: Rec) => string) {
  const reasons = new Map<string, string>();
  eachPair(records, (a, b) => {
    reasons.set(pairKey("person", a.id, b.id), person(a, b));
    reasons.set(pairKey("company", a.id, b.id), company(a, b));
  });
  return reasons;
}

function eachPair<T>(items: T[], visit: (a: T, b: T) => void) {
  items.forEach((a, i) => items.slice(i + 1).forEach((b) => visit(a, b)));
}

interface Facts {
  r: Rec;
  name: Name | null;
  email: string | null;
  domains: Set<string>;
}
type Group = Facts[];
type Link = { fit: "merge" | "review"; reason: string } | null;

const linkedins = (g: Group) => new Set(g.flatMap((f) => f.r.linkedin ?? []));
const twoProfiles = (x: Group, y: Group) => {
  const b = linkedins(y);
  return b.size > 0 && [...linkedins(x)].some((l) => !b.has(l));
};
const names = (g: Group) => g.flatMap((f) => f.name ?? []);
/** A record without a name can still carry one inside its address. */
const namesOrAddress = (g: Group) => g.flatMap((f) => f.name ?? nameFromEmail(f.email) ?? []);
const some = (xs: Name[], ys: Name[], test: (a: Name, b: Name) => boolean) => xs.some((a) => ys.some((b) => test(a, b)));
const meet = <T>(x: Set<T>, y: Set<T>) => [...x].find((v) => y.has(v));
const emails = (g: Group) => new Set(g.flatMap((f) => f.email ?? []));
const domains = (g: Group) => new Set(g.flatMap((f) => [...f.domains]));

const sameLinkedin = (x: Group, y: Group): Link => (meet(linkedins(x), linkedins(y)) ? { fit: "merge", reason: "Same LinkedIn profile" } : null);

const sameEmail = (x: Group, y: Group): Link => {
  if (!meet(emails(x), emails(y))) return null;
  return names(x).length && names(y).length && !some(names(x), names(y), namesFit)
    ? { fit: "review", reason: "Same email address, but the names are different" }
    : { fit: "merge", reason: "Same email address" };
};

const nameAtCompany = (x: Group, y: Group): Link => {
  const domain = meet(domains(x), domains(y));
  if (!domain) return null;
  const [a, b] = [namesOrAddress(x), namesOrAddress(y)];
  if (!some(a, b, namesFit)) return some(a, b, surnameSlip) ? { fit: "review", reason: "Same first name and company, and the surnames differ by one slip" } : null;
  return emails(x).size && emails(y).size
    ? { fit: "review", reason: "Same name at one company, but two different email addresses" }
    : { fit: "merge", reason: `The names fit, and both are at ${domain}` };
};

const pastEmployer = (x: Group, y: Group): Link => {
  const left = (a: Group, b: Group) => a.some((f) => f.r.previousDomain && domains(b).has(f.r.previousDomain.toLowerCase()));
  return some(names(x), names(y), namesFit) && (left(x, y) || left(y, x)) ? { fit: "review", reason: "Only the name and a past employer link these two" } : null;
};

/**
 * Runs one kind of evidence over the current groups. Linked groups are looked at together, never one pair at a time,
 * so the order of the records cannot matter. They merge only when every pair among them fits.
 */
function settle(groups: Group[], link: (x: Group, y: Group) => Link, review: (x: Group, y: Group, reason: string) => void): Group[] {
  const links = new Map<Group, Map<Group, NonNullable<Link>>>(groups.map((g) => [g, new Map()]));
  eachPair(groups, (x, y) => {
    const l = link(x, y);
    if (!l) return;
    links.get(x)!.set(y, l);
    links.get(y)!.set(x, l);
  });
  const seen = new Set<Group>();
  const out: Group[] = [];
  for (const start of groups) {
    if (seen.has(start)) continue;
    seen.add(start);
    const cluster = [start];
    for (const g of cluster) for (const next of links.get(g)!.keys()) if (!seen.has(next)) seen.add(next), cluster.push(next);
    let clear = true;
    eachPair(cluster, (x, y) => {
      if (links.get(x)!.get(y)?.fit !== "merge" || twoProfiles(x, y)) clear = false;
    });
    if (clear) {
      out.push(cluster.flat());
      continue;
    }
    out.push(...cluster);
    eachPair(cluster, (x, y) => {
      const l = links.get(x)!.get(y);
      if (l && !twoProfiles(x, y)) review(x, y, l.fit === "review" ? l.reason : "This fits more than one person");
    });
  }
  return out;
}

function evidence(records: Rec[]): Answer {
  const reviews = new Map<string, string>();
  const reasons = new Map<string, string>();
  const addReview = (kind: Kind) => (x: Group, y: Group, reason: string) => {
    for (const a of x) for (const b of y) {
      const k = pairKey(kind, a.r.id, b.r.id);
      if (!reviews.has(k)) reviews.set(k, reason);
    }
  };

  const facts = records.map((r): Facts => {
    const email = cleanEmail(r);
    return {
      r,
      name: parseName(r.name),
      email: email && !email.shared ? email.address : null,
      domains: new Set([workDomain(r.domain), workDomain(emailDomain(r))].filter((d) => d !== undefined)),
    };
  });

  // Strongest evidence first.
  let people: Group[] = facts.map((f) => [f]);
  for (const link of [sameLinkedin, sameEmail, nameAtCompany, pastEmployer]) people = settle(people, link, addReview("person"));

  for (const g of people) eachPair(g, (a, b) => {
    const direct = sameLinkedin([a], [b]) ?? sameEmail([a], [b]) ?? nameAtCompany([a], [b]);
    reasons.set(pairKey("person", a.r.id, b.r.id), direct?.fit === "merge" ? direct.reason : "Both match another record of this person");
  });

  const person = new Map(people.flatMap((g) => g.map((f) => [f.r.id, g.map((m) => m.r.id).sort()[0]!] as const)));

  // A company is its web domain, unless the names there look like branches that share a website.
  const namesAt = new Map<string, Set<string>>();
  for (const r of records) {
    const d = companyDomain(r);
    const n = companyName(r.company);
    if (d && n) namesAt.set(d, (namesAt.get(d) ?? new Set()).add(n));
  }
  const shared = new Set([...namesAt].filter(([, n]) => [...n].some((a) => [...n].some((b) => looksLikeBranches(a, b)))).map(([d]) => d));
  const knownId = (r: Rec) => {
    const d = companyDomain(r);
    return d && shared.has(d) ? `${d} ${companyName(r.company) || r.id}` : d;
  };
  // A bare name counts only when exactly one known company has it.
  const known = new Map<string, Set<string>>();
  for (const r of records) {
    const id = knownId(r);
    const n = companyName(r.company);
    if (id && n) known.set(n, (known.get(n) ?? new Set()).add(id));
  }
  const byName = (r: Rec) => (knownId(r) ? undefined : known.get(companyName(r.company)));
  const company = groupBy(records, (r) => {
    const fits = byName(r);
    return knownId(r) ?? (fits?.size === 1 ? [...fits][0] : null);
  });
  eachPair(records, (a, b) => {
    const k = pairKey("company", a.id, b.id);
    const bare = byName(a) ?? byName(b);
    const [da, db] = [companyDomain(a), companyDomain(b)];
    reasons.set(k, bare ? "Only one known company has this name" : `Same web domain, ${da}`);
    if (bare && bare.size > 1 && bare.has(knownId(byName(a) ? b : a) ?? "")) reviews.set(k, "More than one company has this name");
    else if (da && da === db) reviews.set(k, "One website, but the names look like separate branches");
    else if (da && db && companyName(a.company) && companyName(a.company) === companyName(b.company) && person.get(a.id) === person.get(b.id))
      reviews.set(k, "Same company name and the same person, but two web domains");
  });

  return {
    person,
    company,
    reviews,
    reasons,
  };
}

/** Every matcher gets the records and nothing else. */
export const MATCHERS: Record<MatcherId, (records: Rec[]) => Answer> = { evidence, name: nameAndCompany, email: emailOnly };
