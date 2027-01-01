import { queryOptions } from "@tanstack/react-query";
import type { AgentInfo, AgentResult, AgentResultInfo, ApprovalInfo, ConnectInfo, HowIdentified, MatcherId, ScoreResult, SetId, SetInfo, Source } from "../../../server/src/types.ts";

export type * from "../../../server/src/types.ts";

async function call<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, { method, ...(body !== undefined && { headers: { "content-type": "application/json" }, body: JSON.stringify(body) }) });
  } catch {
    throw new Error("The Match check server can't be reached. Is it running?");
  }
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) throw new Error(data?.error ?? "The Match check server can't be reached. Is it running?");
  return data;
}

// The sets and matchers cannot change while the page is open.
const fixed = { staleTime: Infinity };

export const setsQuery = queryOptions({ queryKey: ["sets"], queryFn: () => call<SetInfo[]>("/sets"), ...fixed });
export const runQuery = (set: SetId, matcher: MatcherId) =>
  queryOptions({ queryKey: ["run", set, matcher], queryFn: () => call<ScoreResult>(`/sets/${set}/run?matcher=${matcher}`), ...fixed });
export const connectInfoQuery = queryOptions({ queryKey: ["connect-info"], queryFn: () => call<ConnectInfo>("/connect-info"), ...fixed });
export const agentsQuery = queryOptions({ queryKey: ["agents"], queryFn: () => call<AgentInfo[]>("/agents"), refetchInterval: 3000 });
export const agentResultsQuery = queryOptions({ queryKey: ["agent-results"], queryFn: () => call<AgentResultInfo[]>("/agent-results"), refetchInterval: 3000 });
export const agentResultQuery = (id: string) => queryOptions({ queryKey: ["agent-results", id], queryFn: () => call<AgentResult>(`/agent-results/${encodeURIComponent(id)}`), ...fixed });
export const approvalQuery = (id: string) =>
  queryOptions({ queryKey: ["approval", id], queryFn: () => call<ApprovalInfo>(`/approvals/${encodeURIComponent(id)}`), ...fixed, retry: false });

export const scoreCsv = (set: SetId, csv: string) => call<ScoreResult>(`/sets/${set}/score`, "POST", { csv });
export const disconnectAgent = (id: string) => call<void>(`/agents/${id}`, "DELETE");
export const answerApproval = (id: string, allow: boolean) => call<{ redirectTo: string }>(`/approvals/${encodeURIComponent(id)}`, "POST", { allow });

export const SET_NAMES: Record<SetId, string> = { practice: "Practice", fresh: "Fresh", holdout: "Holdout" };
export const MATCHER_NAMES: Record<MatcherId, string> = { evidence: "Evidence", name: "Name and company", email: "Email only" };
export const SOURCE_NAMES: Record<Source, string> = { hubspot: "HubSpot", stripe: "Stripe", posthog: "PostHog", enrichment: "Enrichment" };
export const HOW_NAMES: Record<HowIdentified, string> = { registered: "Registers itself", published: "Published identity", public: "Public client id" };
export const when = (at: number) => new Date(at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
