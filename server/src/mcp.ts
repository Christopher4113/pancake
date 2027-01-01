import { randomUUID } from "node:crypto";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { loadRecords, SETS } from "./data.ts";
import { checkRows, rowsToAnswer, scoreSet } from "./score.ts";
import type { State } from "./state.ts";
import type { SetId } from "./types.ts";

const set = z.enum(SETS as [SetId, ...SetId[]]).describe("Which set of records: practice, fresh or holdout");
const text = (value: unknown, isError = false) => ({ content: [{ type: "text" as const, text: typeof value === "string" ? value : JSON.stringify(value) }], isError });

/** One server per request, bound to the agent that sent it. */
export function createMcp(state: State, connectionId: string) {
  const mcp = new McpServer({ name: "match-check", version: "0.1.0" });
  const used = (tool: string) => {
    const c = state.data.connections.find((x) => x.id === connectionId);
    if (!c) return;
    Object.assign(c, { lastTool: tool, lastUsedAt: Date.now() });
    state.save();
  };

  mcp.registerTool("workspace_get", {
    title: "Check the connection",
    description: "Confirms that the connection works and lists the record sets.",
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, () => {
    used("workspace_get");
    return text({ workspace: "Match check", sets: SETS.map((id) => ({ id, records: loadRecords(id).length })) });
  });

  mcp.registerTool("records_list", {
    title: "List records",
    description: "Returns every record in one set, without the answers. The people and companies are made up.",
    inputSchema: { set },
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, (args) => {
    used("records_list");
    return text({ set: args.set, records: loadRecords(args.set) });
  });

  mcp.registerTool("matches_submit", {
    title: "Submit matches",
    description: "Scores your matches. Send one row for every record in the set. Records with the same person_id are one person, and records with the same company_id are one company. Ids can be any text. Use null when a record has no person or no known company. Returns the score, not the answers.",
    inputSchema: {
      set,
      rows: z.array(z.object({ record_id: z.string().max(40), person_id: z.string().max(200).nullable(), company_id: z.string().max(200).nullable() })).max(500),
    },
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
  }, (args) => {
    used("matches_submit");
    const problem = checkRows(loadRecords(args.set), args.rows);
    if (problem) return text(problem, true);
    const { person, company } = scoreSet(args.set, rowsToAnswer(args.rows));
    const agent = state.data.connections.find((x) => x.id === connectionId)?.name ?? "An agent";
    state.data.submissions.push({ id: randomUUID(), agent, set: args.set, rows: args.rows, at: Date.now() });
    state.save();
    return text({ set: args.set, person, company });
  });

  return mcp;
}
