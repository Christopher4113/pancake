const NICKNAMES: Record<string, string[]> = {
  alex: ["alexander", "alexandra"], andy: ["andrew"], ben: ["benjamin"], beth: ["elizabeth"], bill: ["william"], bob: ["robert"],
  chris: ["christopher", "christina", "christine"], dan: ["daniel"], dave: ["david"], ed: ["edward"], jen: ["jennifer"], jenny: ["jennifer"],
  jim: ["james"], joe: ["joseph"], kate: ["katherine", "catherine"], liz: ["elizabeth"], matt: ["matthew"], mike: ["michael"],
  nick: ["nicholas", "nicola"], pat: ["patrick", "patricia"], rob: ["robert"], sam: ["samuel", "samantha"], steve: ["steven", "stephen"],
  sue: ["susan"], tom: ["thomas"], tony: ["anthony"], will: ["william"],
};

export interface Name {
  first: string;
  last: string;
}

// shortcut: only Cyrillic is spelled out in Latin letters, add a transliteration library when other alphabets matter
const CYRILLIC: Record<string, string> = {
  а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ж: "zh", з: "z", и: "i", к: "k", л: "l", м: "m", н: "n", о: "o", п: "p", р: "r",
  с: "s", т: "t", у: "u", ф: "f", х: "kh", ц: "ts", ч: "ch", ш: "sh", щ: "shch", ъ: "", ы: "y", ь: "", э: "e", ю: "yu", я: "ya", і: "i",
};
const toLatin = (word: string) => (/[а-яі]/.test(word) ? word.replace(/[а-яі]/g, (c) => CYRILLIC[c] ?? c).replace(/ii$/, "i") : word);

const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[а-яі]+/g, toLatin);

export function parseName(raw?: string): Name | null {
  const surnameFirst = /^([^,]+),\s*([^,]+)$/.exec(raw ?? "");
  const words = plain(surnameFirst ? `${surnameFirst[2]} ${surnameFirst[1]}` : (raw ?? "")).replace(/[^\p{L}\s-]/gu, "").split(/\s+/).filter(Boolean);
  if (!words.length) return null;
  return { first: words[0]!, last: words.length > 1 ? words.at(-1)! : "" };
}

/** The name inside an address like first.last@company. */
export function nameFromEmail(address?: string | null): Name | null {
  const m = /^([a-z]+)[._-]([a-z]{2,})@/.exec(address ?? "");
  return m && { first: m[1]!, last: m[2]! };
}

/** Same first name, and surnames one typing slip apart: a letter added, dropped, changed or swapped with its neighbour. */
export function surnameSlip(a: Name, b: Name) {
  if (Math.min(a.last.length, b.last.length) < 5 || a.last === b.last || !namesFit({ ...a, last: "" }, { ...b, last: "" })) return false;
  const [short, long] = a.last.length <= b.last.length ? [a.last, b.last] : [b.last, a.last];
  let i = 0;
  while (i < short.length && short[i] === long[i]) i++;
  const rest = (s: string, n: number) => s.slice(i + n);
  if (short.length !== long.length) return rest(short, 0) === rest(long, 1);
  return rest(short, 1) === rest(long, 1) || (short[i] === long[i + 1] && short[i + 1] === long[i] && rest(short, 2) === rest(long, 2));
}

/** Could these two names belong to one person? Nicknames, initials and a missing surname all fit. */
export function namesFit(a: Name, b: Name) {
  if (a.last && b.last && a.last !== b.last) return false;
  if (a.first.length === 1 || b.first.length === 1) return a.first[0] === b.first[0];
  const forms = (n: string) => [n, ...(NICKNAMES[n] ?? [])];
  return forms(a.first).some((f) => forms(b.first).includes(f));
}

const SUFFIXES = /\s+(inc|llc|ltd|limited|gmbh|corp|corporation|co|plc)\.?$/;
export const companyName = (raw?: string) => plain(raw ?? "").trim().replace(SUFFIXES, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/** "Crumb & Co Leeds" and "Crumb & Co York": the same start, then a different ending on both. */
export function looksLikeBranches(a: string, b: string) {
  const [x, y] = [a.split(" "), b.split(" ")];
  let i = 0;
  while (i < x.length && x[i] === y[i]) i++;
  return i > 0 && i < x.length && i < y.length;
}
