// Shared by the server and the web app. Types only, no imports.
export type SetId = "practice" | "fresh" | "holdout";
export type MatcherId = "evidence" | "name" | "email";
export type Kind = "person" | "company";
export type Source = "hubspot" | "stripe" | "posthog" | "enrichment";

export interface Rec {
  id: string;
  source: Source;
  name?: string;
  email?: string;
  company?: string;
  domain?: string;
  title?: string;
  linkedin?: string;
  previousDomain?: string;
}

export type Outcome = "wrong" | "missed" | "review" | "right";

export interface PairResult {
  a: string;
  b: string;
  kind: Kind;
  outcome: Outcome;
  reason: string;
  truth: string;
}

export interface Tally {
  right: number;
  wrong: number;
  missed: number;
  review: number;
  precision: number | null;
  recall: number | null;
}

export interface CaseInfo {
  title: string;
  tests: string;
  records: string[];
}

export interface ScoreResult {
  set: SetId;
  person: Tally;
  company: Tally;
  pairs: PairResult[];
  cases: CaseInfo[];
  records: Rec[];
}

export interface SetInfo {
  id: SetId;
  cases: number;
  records: number;
}

export type HowIdentified = "registered" | "published" | "public";

export interface ConnectInfo {
  mcpUrl: string;
  publicClientId: string;
}

export interface AgentInfo {
  id: string;
  name: string;
  how: HowIdentified;
  connectedAt: number;
  lastTool: string | null;
  lastUsedAt: number | null;
}

export interface AgentResultInfo {
  id: string;
  agent: string;
  set: SetId;
  wrong: number;
  missed: number;
  at: number;
}

export interface AgentResult extends ScoreResult {
  agent: string;
  at: number;
}

export interface ApprovalInfo {
  client: string;
  returnsTo: string;
  how: HowIdentified;
}
