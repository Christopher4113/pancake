import { readFileSync } from "node:fs";
import type { Rec, SetId } from "./types.ts";

export const SETS: SetId[] = ["practice", "fresh", "holdout"];

export interface KeyCase {
  title: string;
  tests: string;
  records: Record<string, { person: string | null; company: string | null }>;
}

const read = (name: string) => JSON.parse(readFileSync(new URL(`../data/${name}.json`, import.meta.url), "utf8"));

/** What matchers, downloads and agents see. */
export const loadRecords = (set: SetId): Rec[] => read(`${set}.records`);

/** Only scoring may call this. */
export const loadKey = (set: SetId): KeyCase[] => read(`${set}.key`);
