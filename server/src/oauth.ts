import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { Response } from "express";
import { AccessDeniedError, InvalidClientMetadataError, InvalidGrantError, InvalidTargetError, InvalidTokenError } from "@modelcontextprotocol/sdk/server/auth/errors.js";
import type { AuthorizationParams, OAuthServerProvider } from "@modelcontextprotocol/sdk/server/auth/provider.js";
import type { AuthInfo } from "@modelcontextprotocol/sdk/server/auth/types.js";
import type { OAuthClientInformationFull, OAuthTokens } from "@modelcontextprotocol/sdk/shared/auth.js";
import { fetchClientDocument } from "./client-document.ts";
import type { Connection, State } from "./state.ts";
import type { ApprovalInfo, HowIdentified } from "./types.ts";

const MINUTE = 60_000;
const CODE_LIFE = MINUTE;
const REQUEST_LIFE = 10 * MINUTE;
const ACCESS_LIFE = 60 * MINUTE;
const REFRESH_LIFE = 30 * 24 * 60 * MINUTE;
const DOCUMENT_LIFE = 10 * MINUTE;

const secret = () => randomBytes(32).toString("base64url");
const hash = (s: string) => createHash("sha256").update(s).digest("hex");

interface Pending {
  client: OAuthClientInformationFull;
  params: AuthorizationParams;
  expires: number;
}

/** A map whose entries disappear after their time. */
class Expiring<T extends { expires: number }> extends Map<string, T> {
  override get(key: string) {
    for (const [k, v] of this) if (v.expires < Date.now()) this.delete(k);
    return super.get(key);
  }
}

export interface ProviderOptions {
  state: State;
  webUrl: string;
  mcpUrl: string;
  publicClientId: string;
  fetchDocument?: typeof fetchClientDocument;
}

export class Provider implements OAuthServerProvider {
  private requests = new Expiring<Pending>();
  private codes = new Expiring<Pending>();
  private documents = new Expiring<{ client: OAuthClientInformationFull; expires: number }>();
  readonly publicClient: OAuthClientInformationFull;

  constructor(private o: ProviderOptions) {
    this.publicClient = {
      client_id: o.publicClientId,
      client_name: "A command-line agent",
      redirect_uris: [
        "http://localhost:8787/callback",
        "http://127.0.0.1:8787/callback",
        "cursor://anysphere.cursor-mcp/oauth/callback",
        "https://www.cursor.com/agents/mcp/oauth/callback",
      ],
      token_endpoint_auth_method: "none",
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
    };
  }

  clientsStore = {
    getClient: async (id: string) => {
      if (id === this.o.publicClientId) return this.publicClient;
      const registered = Object.hasOwn(this.o.state.data.clients, id) ? this.o.state.data.clients[id] : undefined;
      if (registered || !id.startsWith("https://")) return registered;
      const cached = this.documents.get(id);
      if (cached) return cached.client;
      const client = await (this.o.fetchDocument ?? fetchClientDocument)(id);
      checkCallbacks(client.redirect_uris);
      this.documents.set(id, { client, expires: Date.now() + DOCUMENT_LIFE });
      return client;
    },
    registerClient: (given: Omit<OAuthClientInformationFull, "client_id" | "client_id_issued_at">) => {
      // Every client is public and proves itself with PKCE, so there is no client secret to keep.
      const { client_secret: _, client_secret_expires_at: __, ...rest } = given;
      checkCallbacks(rest.redirect_uris);
      const client = { ...rest, token_endpoint_auth_method: "none", client_id: randomUUID(), client_id_issued_at: Math.floor(Date.now() / 1000) };
      this.o.state.data.clients[client.client_id] = client;
      this.o.state.save();
      return client;
    },
  };

  private how(id: string): HowIdentified {
    return id === this.o.publicClientId ? "public" : id.startsWith("https://") ? "published" : "registered";
  }

  private checkResource(resource?: URL) {
    if (resource && resource.href.replace(/\/$/, "") !== this.o.mcpUrl) throw new InvalidTargetError("This server only signs in to its own MCP address");
  }

  async authorize(client: OAuthClientInformationFull, params: AuthorizationParams, res: Response) {
    this.checkResource(params.resource);
    const id = secret();
    this.requests.set(id, { client, params, expires: Date.now() + REQUEST_LIFE });
    res.redirect(302, `${this.o.webUrl}/connect/approve?request=${id}`);
  }

  approval(id: string): ApprovalInfo | null {
    const r = this.requests.get(id);
    if (!r) return null;
    const to = new URL(r.params.redirectUri);
    return { client: nameOf(r.client), returnsTo: `${to.protocol}//${to.host}`, how: this.how(r.client.client_id) };
  }

  /** Answers a pending request once. Returns the link that takes the person back to their agent. */
  answer(id: string, allow: boolean): string | null {
    const r = this.requests.get(id);
    if (!r) return null;
    this.requests.delete(id);
    const back = new URL(r.params.redirectUri);
    if (allow) {
      const code = secret();
      this.codes.set(hash(code), { ...r, expires: Date.now() + CODE_LIFE });
      back.searchParams.set("code", code);
    } else {
      const denied = new AccessDeniedError("The connection was cancelled");
      back.searchParams.set("error", denied.errorCode);
      back.searchParams.set("error_description", denied.message);
    }
    if (r.params.state) back.searchParams.set("state", r.params.state);
    return back.href;
  }

  private findCode(client: OAuthClientInformationFull, code: string) {
    const c = this.codes.get(hash(code));
    if (!c || c.client.client_id !== client.client_id) throw new InvalidGrantError("This code is not valid, or it was already used");
    return c;
  }

  async challengeForAuthorizationCode(client: OAuthClientInformationFull, code: string) {
    return this.findCode(client, code).params.codeChallenge;
  }

  async exchangeAuthorizationCode(client: OAuthClientInformationFull, code: string, _verifier?: string, redirectUri?: string, resource?: URL) {
    const c = this.findCode(client, code);
    this.codes.delete(hash(code));
    if (redirectUri !== undefined && redirectUri !== c.params.redirectUri) throw new InvalidGrantError("The return address does not match the one used to sign in");
    this.checkResource(resource);
    const how = this.how(client.client_id);
    const { data } = this.o.state;
    // Signing in again with its own registration replaces the old connection. The other two ids can be shared by many apps.
    data.connections = data.connections.filter((x) => x.refreshExpires > Date.now() && !(how === "registered" && x.clientId === client.client_id));
    const connection: Connection = {
      id: randomUUID(), clientId: client.client_id, name: nameOf(client), how, connectedAt: Date.now(), lastTool: null, lastUsedAt: null,
      accessHash: "", accessExpires: 0, refreshHash: "", refreshExpires: 0,
    };
    data.connections.push(connection);
    return this.issue(connection);
  }

  async exchangeRefreshToken(client: OAuthClientInformationFull, refreshToken: string, _scopes?: string[], resource?: URL) {
    const h = hash(refreshToken);
    const c = this.o.state.data.connections.find((x) => x.refreshHash === h && x.clientId === client.client_id && x.refreshExpires > Date.now());
    if (!c) throw new InvalidGrantError("This refresh token is not valid, or it was already used");
    this.checkResource(resource);
    return this.issue(c);
  }

  private issue(c: Connection): OAuthTokens {
    const access = secret();
    const refresh = secret();
    Object.assign(c, { accessHash: hash(access), accessExpires: Date.now() + ACCESS_LIFE, refreshHash: hash(refresh), refreshExpires: Date.now() + REFRESH_LIFE });
    this.o.state.save();
    return { access_token: access, token_type: "Bearer", expires_in: ACCESS_LIFE / 1000, refresh_token: refresh };
  }

  async verifyAccessToken(token: string): Promise<AuthInfo> {
    const h = hash(token);
    const c = this.o.state.data.connections.find((x) => x.accessHash === h);
    if (!c) throw new InvalidTokenError("This connection is not active");
    return { token, clientId: c.clientId, scopes: [], expiresAt: c.accessExpires / 1000, extra: { connectionId: c.id } };
  }
}

/** A sign-in code must not travel unencrypted to another computer. */
function checkCallbacks(uris: string[]) {
  const bad = uris.find((u) => new URL(u).protocol === "http:" && !["localhost", "127.0.0.1", "[::1]"].includes(new URL(u).hostname));
  if (bad) throw new InvalidClientMetadataError("A plain http return address must be on this computer");
}

/** The name is chosen by the client. Control and direction characters could make it read as something else. */
const nameOf = (c: OAuthClientInformationFull) => (c.client_name ?? "").replace(/[\p{C}\p{Zl}\p{Zp}]/gu, "").trim().slice(0, 60) || "An unnamed app";
