import { Tabs } from "@base-ui/react/tabs";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { toast } from "sonner";
import { Button, Card, CardTitle, Copyable, ErrorNote, PageTitle } from "../components/ui.tsx";
import { agentResultsQuery, agentsQuery, connectInfoQuery, disconnectAgent, HOW_NAMES, SET_NAMES, when } from "../lib/api.ts";

const PROMPT = "Use match-check. Call workspace_get, then records_list for the practice set. Work out which records are the same person and which are the same company, then call matches_submit once with a row for every record. Don't read any local files.";
const WAYS = [
  [HOW_NAMES.registered, "Dynamic registration. The agent signs itself up the first time it connects."],
  [HOW_NAMES.published, "Client metadata document. The agent's id is a link to a small file that describes it."],
  [HOW_NAMES.public, "Typed into the config. For agents that need an id handed to them."],
];

const config = (url: string, clientId?: string) =>
  JSON.stringify({ mcpServers: { "match-check": { url, ...(clientId && { auth: { CLIENT_ID: clientId } }) } } }, null, 2);

const tab = "rounded-lg px-3 py-2 font-medium text-muted-foreground hover:bg-accent data-[active]:bg-accent data-[active]:text-foreground";
const Panel = ({ value, children }: { value: string; children: ReactNode }) => <Tabs.Panel value={value} className="mt-4 space-y-3">{children}</Tabs.Panel>;

export function AgentsPage(): ReactNode {
  const info = useQuery(connectInfoQuery);
  const agents = useQuery(agentsQuery);
  const results = useQuery(agentResultsQuery);
  const client = useQueryClient();
  const disconnect = useMutation({
    mutationFn: disconnectAgent,
    onSuccess: () => (toast.success("Disconnected"), client.invalidateQueries({ queryKey: agentsQuery.queryKey })),
    onError: (e) => toast.error(e.message),
  });

  return (
    <>
      <PageTitle title="Connect an agent">Any MCP client can take the test. It gets the records, never the answers.</PageTitle>
      <div className="space-y-4">
        {info.error && <ErrorNote>{info.error.message}</ErrorNote>}
        {info.data && (
          <Card>
            <CardTitle>MCP address</CardTitle>
            <div className="mt-3"><Copyable text={info.data.mcpUrl} label="MCP address" /></div>
            <Tabs.Root defaultValue="grok" className="mt-5">
              <Tabs.List aria-label="Setup by agent" className="flex flex-wrap gap-1">
                <Tabs.Tab value="grok" className={tab}>Grok Build</Tabs.Tab>
                <Tabs.Tab value="claude" className={tab}>Claude Code</Tabs.Tab>
                <Tabs.Tab value="codex" className={tab}>Codex</Tabs.Tab>
              </Tabs.List>
              <Panel value="grok">
                <p><span className="text-muted-foreground">Formerly Cursor.</span> Add this to <code className="font-mono">mcp.json</code>. <a className="text-info underline underline-offset-2" href="https://docs.grok.com/build/agents-window/mcp" target="_blank" rel="noreferrer">Where the file lives</a></p>
                <Copyable text={config(info.data.mcpUrl)} label="Grok Build setup" />
                <p className="pt-2 font-medium">If your client can't register itself</p>
                <Copyable text={config(info.data.mcpUrl, info.data.publicClientId)} label="Grok Build setup with a client id" />
              </Panel>
              <Panel value="claude">
                <Copyable text={`claude mcp add --transport http match-check ${info.data.mcpUrl}`} label="Claude Code command" />
                <p>Then type <code className="font-mono">/mcp</code> in Claude Code to sign in.</p>
              </Panel>
              <Panel value="codex">
                <Copyable text={`codex mcp add match-check --url ${info.data.mcpUrl}`} label="Codex command" />
              </Panel>
            </Tabs.Root>
          </Card>
        )}

        <Card>
          <CardTitle>Ask it to take the test</CardTitle>
          <p className="caption mt-1 mb-3">Open the agent in an empty folder first, so it works only from the records.</p>
          <Copyable text={PROMPT} label="prompt" />
        </Card>

        <Card>
          <CardTitle>Connected</CardTitle>
          {agents.error && <div className="mt-3"><ErrorNote>{agents.error.message}</ErrorNote></div>}
          {agents.data?.length === 0 && <p className="mt-2 text-muted-foreground">No agents yet. Add the address above to one.</p>}
          <ul className="mt-1 divide-y divide-border">
            {agents.data?.map((a) => (
              <li key={a.id} className="flex items-center justify-between gap-4 py-2.5">
                <div className="min-w-0">
                  <p className="font-semibold break-words">{a.name}</p>
                  <p className="caption">{HOW_NAMES[a.how]}. {a.lastTool && a.lastUsedAt ? `Last used ${a.lastTool}, ${when(a.lastUsedAt)}` : `Connected ${when(a.connectedAt)}, no tools used yet`}</p>
                </div>
                <Button second disabled={disconnect.isPending} aria-label={`Disconnect ${a.name}`} onClick={() => disconnect.mutate(a.id)}>Disconnect</Button>
              </li>
            ))}
          </ul>
        </Card>

        <Card>
          <CardTitle>Results from agents</CardTitle>
          {results.error && <div className="mt-3"><ErrorNote>{results.error.message}</ErrorNote></div>}
          {results.data?.length === 0 && <p className="mt-2 text-muted-foreground">No results yet. They show up here when an agent submits its matches.</p>}
          <ul className="mt-1 divide-y divide-border">
            {results.data?.map((r) => (
              <li key={r.id}>
                <Link to="/agents/results/$id" params={{ id: r.id }} className="-mx-2 flex flex-wrap items-baseline justify-between gap-x-4 rounded-lg px-2 py-2.5 hover:bg-accent">
                  <span className="min-w-0 font-semibold break-words">{r.agent} <span className="font-normal text-muted-foreground">on {SET_NAMES[r.set]}</span></span>
                  <span className="caption">{r.wrong} wrong {r.wrong === 1 ? "merge" : "merges"}, {r.missed} missed, {when(r.at)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>

        <Card>
          <CardTitle>Ways in</CardTitle>
          <table className="mt-2 w-full text-left">
            <thead className="sr-only"><tr><th scope="col">Way</th><th scope="col">How it works</th></tr></thead>
            <tbody>
              {WAYS.map(([name, text]) => (
                <tr key={name} className="border-b border-border align-top last:border-0">
                  <th scope="row" className="w-32 py-2.5 pr-4 font-semibold sm:w-44">{name}</th>
                  <td className="py-2.5 text-muted-foreground">{text}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </div>
    </>
  );
}
