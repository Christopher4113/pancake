import express, { type ErrorRequestHandler, type RequestHandler } from "express";
import { metadataHandler } from "@modelcontextprotocol/sdk/server/auth/handlers/metadata.js";
import { requireBearerAuth } from "@modelcontextprotocol/sdk/server/auth/middleware/bearerAuth.js";
import { createOAuthMetadata, getOAuthProtectedResourceMetadataUrl, mcpAuthRouter } from "@modelcontextprotocol/sdk/server/auth/router.js";
import { hostHeaderValidation } from "@modelcontextprotocol/sdk/server/middleware/hostHeaderValidation.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { z } from "zod";
import { parseAnswer, recordsToCsv } from "./csv.ts";
import { loadKey, loadRecords, SETS } from "./data.ts";
import { MATCHERS } from "./match.ts";
import { createMcp } from "./mcp.ts";
import { Provider, type ProviderOptions } from "./oauth.ts";
import { checkRows, rowsToAnswer, scoreSet } from "./score.ts";
import type { State } from "./state.ts";
import type { AgentInfo, AgentResult, AgentResultInfo, ConnectInfo, MatcherId, ScoreResult, SetId, SetInfo } from "./types.ts";

class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export interface AppOptions {
  state: State;
  serverUrl?: string;
  webUrl?: string;
  fetchDocument?: ProviderOptions["fetchDocument"];
}

export function createApp({ state, serverUrl = "http://localhost:8788", webUrl = "http://localhost:5173", fetchDocument }: AppOptions) {
  const mcpUrl = `${serverUrl}/mcp`;
  const publicPath = "/.well-known/mcp-clients/generic-cli.json";
  const provider = new Provider({ state, webUrl, mcpUrl, publicClientId: serverUrl + publicPath, fetchDocument });
  const app = express();
  app.disable("x-powered-by");
  // Stops another website from reaching this server by pointing its own name at this computer.
  app.use(hostHeaderValidation(["localhost", "127.0.0.1"]));

  // --- Sign-in ---
  app.get(publicPath, (_req, res) => void res.json(provider.publicClient));
  const auth = { provider, issuerUrl: new URL(serverUrl), resourceServerUrl: new URL(mcpUrl), resourceName: "Match check" };
  app.use("/.well-known/oauth-authorization-server", metadataHandler({
    ...createOAuthMetadata(auth),
    token_endpoint_auth_methods_supported: ["none"],
    client_id_metadata_document_supported: true,
  }));
  app.use(mcpAuthRouter(auth));

  // --- MCP ---
  app.all("/mcp", requireBearerAuth({ verifier: provider, resourceMetadataUrl: getOAuthProtectedResourceMetadataUrl(new URL(mcpUrl)) }), express.json({ limit: "1mb" }), async (req, res) => {
    if (req.method !== "POST") return void res.status(405).set("Allow", "POST").json({ jsonrpc: "2.0", error: { code: -32000, message: "Method not allowed." }, id: null });
    const mcp = createMcp(state, req.auth!.extra!.connectionId as string);
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
    res.on("close", () => void mcp.close());
    await mcp.connect(transport);
    await transport.handleRequest(req, res, req.body);
  });

  // --- Web API ---
  const api = express.Router();
  const ownPageOnly: RequestHandler = (req, _res, next) => next(req.method === "GET" || req.get("origin") === webUrl ? undefined : new HttpError(403, `Only the Match check page at ${webUrl} can do this.`));
  api.use(ownPageOnly, express.json({ limit: "1mb" }), (_req, res, next) => void (res.set("Cache-Control", "no-store"), next()));

  const setOf = (value: unknown): SetId => {
    if (!SETS.includes(value as SetId)) throw new HttpError(404, "There is no set with that name.");
    return value as SetId;
  };

  api.get("/sets", (_req, res) => void res.json(SETS.map((id): SetInfo => ({ id, cases: loadKey(id).length, records: loadRecords(id).length }))));

  api.get("/sets/:set/run", (req, res) => {
    const set = setOf(req.params.set);
    const matcher = String(req.query.matcher);
    if (!Object.hasOwn(MATCHERS, matcher)) throw new HttpError(404, "There is no matcher with that name.");
    res.json(scoreSet(set, MATCHERS[matcher as MatcherId](loadRecords(set))) satisfies ScoreResult);
  });

  api.get("/sets/:set/records.csv", (req, res) => {
    const set = setOf(req.params.set);
    res.attachment(`match-check-${set}.csv`).type("text/csv").send(recordsToCsv(loadRecords(set)));
  });

  api.post("/sets/:set/score", (req, res) => {
    const set = setOf(req.params.set);
    const { csv } = z.object({ csv: z.string() }).parse(req.body);
    let rows;
    try {
      rows = parseAnswer(csv);
    } catch (e) {
      throw new HttpError(400, (e as Error).message);
    }
    const problem = checkRows(loadRecords(set), rows);
    if (problem) throw new HttpError(400, problem);
    res.json(scoreSet(set, rowsToAnswer(rows)) satisfies ScoreResult);
  });

  api.get("/connect-info", (_req, res) => void res.json({ mcpUrl, publicClientId: serverUrl + publicPath } satisfies ConnectInfo));

  api.get("/agents", (_req, res) => {
    const live = state.data.connections.filter((c) => c.refreshExpires > Date.now());
    res.json(live.map(({ id, name, how, connectedAt, lastTool, lastUsedAt }): AgentInfo => ({ id, name, how, connectedAt, lastTool, lastUsedAt })));
  });

  api.delete("/agents/:id", (req, res) => {
    state.data.connections = state.data.connections.filter((c) => c.id !== req.params.id);
    state.save();
    res.status(204).end();
  });

  api.get("/agent-results", (_req, res) => {
    res.json(state.data.submissions.map((s): AgentResultInfo => {
      const { person, company } = scoreSet(s.set, rowsToAnswer(s.rows));
      return { id: s.id, agent: s.agent, set: s.set, at: s.at, wrong: person.wrong + company.wrong, missed: person.missed + company.missed };
    }).reverse());
  });

  api.get("/agent-results/:id", (req, res) => {
    const s = state.data.submissions.find((x) => x.id === req.params.id);
    if (!s) throw new HttpError(404, "There is no result with that id.");
    res.json({ ...scoreSet(s.set, rowsToAnswer(s.rows)), agent: s.agent, at: s.at } satisfies AgentResult);
  });

  const expired = () => new HttpError(404, "This request has expired or was already answered. Start again from your agent.");
  api.get("/approvals/:id", (req, res) => {
    const info = provider.approval(req.params.id);
    if (!info) throw expired();
    res.json(info);
  });
  api.post("/approvals/:id", (req, res) => {
    const { allow } = z.object({ allow: z.boolean() }).parse(req.body);
    const redirectTo = provider.answer(req.params.id, allow);
    if (!redirectTo) throw expired();
    res.json({ redirectTo });
  });

  api.use(() => {
    throw new HttpError(404, "Not found.");
  });
  const onError: ErrorRequestHandler = (err, _req, res, _next) => {
    const status = err instanceof z.ZodError ? 400 : Number(err.status) || 500;
    if (status === 500) console.error(err);
    const message = err instanceof HttpError ? err.message : status === 413 ? "That file is too large. The limit is 1 MB." : status === 400 ? "The request could not be read." : "Something went wrong on the server.";
    res.status(status).json({ error: message });
  };
  api.use(onError);
  app.use("/api", api);
  return app;
}
