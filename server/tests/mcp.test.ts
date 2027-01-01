import { createServer, type Server } from "node:http";
import { mkdtempSync, readFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { UnauthorizedError, type OAuthClientProvider } from "@modelcontextprotocol/sdk/client/auth.js";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type { OAuthClientInformationMixed, OAuthTokens } from "@modelcontextprotocol/sdk/shared/auth.js";
import { createApp } from "../src/app.ts";
import { checkDocumentUrl, fetchClientDocument, isPublicAddress, readDocument } from "../src/client-document.ts";
import { loadKey, loadRecords } from "../src/data.ts";
import { State } from "../src/state.ts";

const WEB = "http://localhost:5173";
const CURSOR = ["cursor://anysphere.cursor-mcp/oauth/callback", "https://www.cursor.com/agents/mcp/oauth/callback", "http://localhost:8787/callback"];
const DOCUMENT = "https://agent.example/client.json";

let server: Server;
let base: string;
let file: string;

async function start(port = 0) {
  server = createServer();
  await new Promise<void>((done) => server.listen(port, "localhost", done));
  base = `http://localhost:${(server.address() as AddressInfo).port}`;
  server.on("request", createApp({
    state: new State(file), serverUrl: base, webUrl: WEB,
    fetchDocument: async (url) => ({ client_id: url, client_name: "Document Agent", redirect_uris: ["http://localhost/callback"] }),
  }));
}
const stop = () => new Promise<void>((done) => (server.close(() => done()), server.closeAllConnections()));

beforeEach(async () => {
  file = join(mkdtempSync(join(tmpdir(), "match-check-")), "state.json");
  await start();
});
afterEach(stop);

/** A client the way an agent would build one on the SDK. */
function agent(redirectUrl: string, options: { clientId?: string; documentUrl?: string } = {}) {
  let info: OAuthClientInformationMixed | undefined = options.clientId ? { client_id: options.clientId } : undefined;
  let tokens: OAuthTokens | undefined;
  let verifier = "";
  const seen: { url?: URL } = {};
  const provider: OAuthClientProvider = {
    redirectUrl,
    clientMetadataUrl: options.documentUrl,
    clientMetadata: { client_name: "Cursor", redirect_uris: CURSOR.includes(redirectUrl) ? CURSOR : [redirectUrl], token_endpoint_auth_method: "none" },
    state: () => "state-1",
    clientInformation: () => info,
    saveClientInformation: (i) => void (info = i),
    tokens: () => tokens,
    saveTokens: (t) => void (tokens = t),
    redirectToAuthorization: (url) => void (seen.url = url),
    saveCodeVerifier: (v) => void (verifier = v),
    codeVerifier: () => verifier,
  };
  const transport = () => new StreamableHTTPClientTransport(new URL(`${base}/mcp`), { authProvider: provider });
  const connect = async () => {
    const c = new Client({ name: "test", version: "1" });
    await c.connect(transport());
    return c;
  };
  return { seen, connect, finish: (code: string) => transport().finishAuth(code), tokens: () => tokens!, clientId: () => info!.client_id, verifier: () => verifier };
}

const answer = (request: string, allow: boolean, origin: string | null = WEB) =>
  fetch(`${base}/api/approvals/${request}`, { method: "POST", headers: { "content-type": "application/json", ...(origin && { origin }) }, body: JSON.stringify({ allow }) });

async function openRequest(a: ReturnType<typeof agent>) {
  await expect(a.connect()).rejects.toBeInstanceOf(UnauthorizedError);
  const res = await fetch(a.seen.url!, { redirect: "manual" });
  const to = new URL(res.headers.get("location")!);
  expect(to.origin + to.pathname).toBe(`${WEB}/connect/approve`);
  return to.searchParams.get("request")!;
}
async function signIn(a: ReturnType<typeof agent>) {
  const { redirectTo } = (await (await answer(await openRequest(a), true)).json()) as { redirectTo: string };
  const back = new URL(redirectTo);
  expect(back.searchParams.get("state")).toBe("state-1");
  const code = back.searchParams.get("code")!;
  await a.finish(code);
  return { back, code };
}
const token = (body: Record<string, string>) => fetch(`${base}/token`, { method: "POST", body: new URLSearchParams(body) });
const agents = async () => (await fetch(`${base}/api/agents`)).json() as Promise<{ id: string; how: string; name: string; lastTool: string }[]>;
const textOf = (r: unknown) => (r as { content: { text: string }[] }).content[0]!.text;

describe("signing in", () => {
  it.each(CURSOR)("registers itself and returns to %s", async (callback) => {
    const a = agent(callback);
    const { back } = await signIn(a);
    expect(back.href.startsWith(callback)).toBe(true);
    await (await a.connect()).callTool({ name: "workspace_get" });
    expect(await agents()).toMatchObject([{ how: "registered", name: "Cursor", lastTool: "workspace_get" }]);
  });

  it("accepts a client metadata document, on any localhost port", async () => {
    const a = agent("http://localhost:54321/callback", { documentUrl: DOCUMENT });
    await signIn(a);
    expect(a.clientId()).toBe(DOCUMENT);
    expect(await agents()).toMatchObject([{ how: "published", name: "Document Agent" }]);
  });

  it("accepts the public client id", async () => {
    const clientId = `${base}/.well-known/mcp-clients/generic-cli.json`;
    expect(await (await fetch(clientId)).json()).toMatchObject({ client_id: clientId });
    await signIn(agent("http://localhost:8787/callback", { clientId }));
    await signIn(agent("http://localhost:3000/callback", { clientId }));
    expect((await agents()).map((x) => x.how)).toEqual(["public", "public"]);
  });

  it("lists registration and metadata documents", async () => {
    const meta = await (await fetch(`${base}/.well-known/oauth-authorization-server`)).json();
    expect(meta).toMatchObject({ registration_endpoint: `${base}/register`, client_id_metadata_document_supported: true, code_challenge_methods_supported: ["S256"] });
  });

  it("refuses a return address that was not registered", async () => {
    const a = agent(CURSOR[0]!);
    await openRequest(a);
    for (const bad of ["cursor://other/oauth/callback", "https://www.cursor.com/other", "http://localhost:8787/other"]) {
      const url = new URL(a.seen.url!);
      url.searchParams.set("redirect_uri", bad);
      expect((await fetch(url, { redirect: "manual" })).status).toBe(400);
    }
    const res = await fetch(`${base}/register`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ redirect_uris: ["http://elsewhere.example/cb"] }) });
    expect(res.status).toBe(400);
  });

  it("returns an error and connects nothing on Cancel", async () => {
    const request = await openRequest(agent(CURSOR[2]!));
    const { redirectTo } = (await (await answer(request, false)).json()) as { redirectTo: string };
    expect(Object.fromEntries(new URL(redirectTo).searchParams)).toMatchObject({ error: "access_denied", state: "state-1" });
    expect(await agents()).toEqual([]);
    expect((await answer(request, true)).status).toBe(404);
  });

  it("only lets our own page approve", async () => {
    const request = await openRequest(agent(CURSOR[2]!));
    expect((await answer(request, true, "https://evil.example")).status).toBe(403);
    expect((await answer(request, true, null)).status).toBe(403);
    expect((await answer(request, true)).status).toBe(200);
  });

  it("uses a code once, swaps refresh tokens, and stores neither in the clear", async () => {
    const a = agent(CURSOR[2]!);
    const { code } = await signIn(a);
    expect((await token({ grant_type: "authorization_code", client_id: a.clientId(), code, code_verifier: a.verifier(), redirect_uri: CURSOR[2]! })).status).toBe(400);
    const first = a.tokens();
    const refresh = { grant_type: "refresh_token", client_id: a.clientId(), refresh_token: first.refresh_token! };
    const next = (await (await token(refresh)).json()) as OAuthTokens;
    expect(next.refresh_token).not.toBe(first.refresh_token);
    expect((await token(refresh)).status).toBe(400);
    const saved = readFileSync(file, "utf8");
    for (const t of [code, first.access_token, first.refresh_token!, next.access_token, next.refresh_token!]) expect(saved).not.toContain(t);
  });

  it("keeps a connection across a restart, until it is disconnected", async () => {
    const a = agent(CURSOR[2]!);
    await signIn(a);
    const { port } = server.address() as AddressInfo;
    await stop();
    await start(port);
    await (await a.connect()).callTool({ name: "workspace_get" });
    const [{ id } = { id: "" }] = await agents();
    expect((await fetch(`${base}/api/agents/${id}`, { method: "DELETE" })).status).toBe(403);
    expect((await fetch(`${base}/api/agents/${id}`, { method: "DELETE", headers: { origin: WEB } })).status).toBe(204);
    expect((await fetch(`${base}/mcp`, { method: "POST", headers: { authorization: `Bearer ${a.tokens().access_token}` } })).status).toBe(401);
  });
});

it("serves records without answers, scores a submission and lists it", async () => {
  const a = agent(CURSOR[2]!);
  await signIn(a);
  const c = await a.connect();
  expect((await c.listTools()).tools.map((t) => t.name)).toEqual(["workspace_get", "records_list", "matches_submit"]);
  const listed = textOf(await c.callTool({ name: "records_list", arguments: { set: "practice" } }));
  expect(JSON.parse(listed)).toEqual({ set: "practice", records: loadRecords("practice") });
  const key = loadKey("practice");
  for (const k of key) expect(listed).not.toContain(k.tests);

  const rows = key.flatMap((k) => Object.entries(k.records).map(([record_id, t]) => ({ record_id, person_id: t.person, company_id: t.company })));
  const bad = await c.callTool({ name: "matches_submit", arguments: { set: "practice", rows: rows.slice(1) } });
  expect(bad.isError).toBe(true);
  expect(textOf(bad)).toBe(`Missing records: ${rows[0]!.record_id}.`);
  const score = JSON.parse(textOf(await c.callTool({ name: "matches_submit", arguments: { set: "practice", rows } })));
  expect(Object.keys(score)).toEqual(["set", "person", "company"]);
  expect(score.person).toMatchObject({ wrong: 0, missed: 0, recall: 1 });
  const results = (await (await fetch(`${base}/api/agent-results`)).json()) as { id: string }[];
  expect(results).toMatchObject([{ agent: "Cursor", set: "practice", wrong: 0, missed: 0 }]);
  expect((await fetch(`${base}/api/agent-results/${results[0]!.id}`)).status).toBe(200);
});

describe("client metadata documents", () => {
  it("only reaches public https addresses", async () => {
    for (const ip of ["127.0.0.1", "10.1.2.3", "172.20.0.1", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "::1", "::ffff:10.0.0.1", "fd00::1", "fe80::1", "2002:0a00:0001::"]) expect(isPublicAddress(ip), ip).toBe(false);
    for (const ip of ["93.184.215.14", "2606:4700::1111"]) expect(isPublicAddress(ip), ip).toBe(true);
    for (const url of ["http://a.example/c.json", "https://a.example/", "https://u:p@a.example/c", "https://a.example:8443/c", "https://a.example/c#x"]) expect(() => checkDocumentUrl(url), url).toThrow("plain https link");
    await expect(fetchClientDocument("https://127.0.0.1/c.json")).rejects.toThrow("not on the public internet");
    await expect(fetchClientDocument("https://localhost/c.json")).rejects.toThrow("not on the public internet");
  });

  it("must name its own link", () => {
    const doc = { client_id: DOCUMENT, redirect_uris: ["http://localhost/callback"] };
    expect(readDocument(DOCUMENT, JSON.stringify(doc)).client_id).toBe(DOCUMENT);
    expect(() => readDocument(DOCUMENT, JSON.stringify({ ...doc, client_id: "https://other.example/c.json" }))).toThrow("does not name its own link");
  });
});
