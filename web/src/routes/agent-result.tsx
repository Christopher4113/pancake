import type { ReactNode } from "react";
import { ArrowLeftIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { getRouteApi, Link } from "@tanstack/react-router";
import { Result } from "../components/result.tsx";
import { ErrorNote, PageTitle } from "../components/ui.tsx";
import { agentResultQuery, SET_NAMES, when } from "../lib/api.ts";

export function AgentResultPage(): ReactNode {
  const { id } = getRouteApi("/app/agents/results/$id").useParams();
  const { data, error, isPending } = useQuery(agentResultQuery(id));
  return (
    <>
      <Link to="/agents" className="mb-4 inline-flex items-center gap-1.5 rounded-md text-muted-foreground hover:text-foreground"><ArrowLeftIcon size={14} aria-hidden /> Agents</Link>
      {isPending && <p className="text-muted-foreground">Loading the result…</p>}
      {error && <ErrorNote>{error.message}</ErrorNote>}
      {data && (
        <>
          <PageTitle title={`${data.agent} on ${SET_NAMES[data.set]}`}>Sent in {when(data.at)}.</PageTitle>
          <Result result={data} noReview />
        </>
      )}
    </>
  );
}
