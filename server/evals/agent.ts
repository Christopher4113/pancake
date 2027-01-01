// A stand-in agent for trying the sign-in by hand: registers, waits for approval in the browser, then takes the test.
// Usage: npx tsx evals/agent.ts [public client id]
import { createServer } from "node:http";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type { OAuthClientInformationMixed, OAuthTokens } from "@modelcontextprotocol/sdk/shared/auth.js";
import { MATCHERS } from "../src/match.ts";

const MCP = new URL("http://localhost:8788/mcp");
const callback = "http://localhost:8787/callback";
let info: OAuthClientInformationMixed | undefined = process.argv[2] ? { client_id: process.argv[2] } : undefined;
let tokens: OAuthTokens | undefined;
let verifier = "";
const authProvider = {
  redirectUrl: callback,
  clientMetadata: { client_name: "Stand-in agent", redirect_uris: [callback], token_endpoint_auth_method: "none" },
  state: () => "s",
  clientInformation: () => info,
  saveClientInformation: (i: OAuthClientInformationMixed) => void (info = i),
  tokens: () => tokens,
  saveTokens: (t: OAuthTokens) => void (tokens = t),
  redirectToAuthorization: (url: URL) => console.log(`Open ${url}`),
  saveCodeVerifier: (v: string) => void (verifier = v),
  codeVerifier: () => verifier,
};
const transport = () => new StreamableHTTPClientTransport(MCP, { authProvider });
const returned = new Promise<URLSearchParams>((done) => {
  const s = createServer((req, res) => {
    res.end("You can close this tab.");
    s.close();
    done(new URL(req.url!, callback).searchParams);
  }).listen(8787, "localhost");
});
await new Client({ name: "agent", version: "1" }).connect(transport()).catch(() => {});
const answer = await returned;
if (answer.has("error")) {
  console.log(`Refused: ${answer.get("error")} (${answer.get("error_description")})`);
  process.exit(0);
}
await transport().finishAuth(answer.get("code")!);
const client = new Client({ name: "agent", version: "1" });
await client.connect(transport());
const textOf = (r: unknown) => (r as { content: { text: string }[] }).content[0]!.text;
console.log(textOf(await client.callTool({ name: "workspace_get" })));
const { records } = JSON.parse(textOf(await client.callTool({ name: "records_list", arguments: { set: "practice" } })));
const matched = MATCHERS.name(records);
const rows = records.map((r: { id: string }) => ({ record_id: r.id, person_id: matched.person.get(r.id) ?? null, company_id: matched.company.get(r.id) ?? null }));
console.log(textOf(await client.callTool({ name: "matches_submit", arguments: { set: "practice", rows } })));
process.exit(0);
