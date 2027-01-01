import { lookup } from "node:dns/promises";
import { request } from "node:https";
import { BlockList, isIP } from "node:net";
import { InvalidClientError } from "@modelcontextprotocol/sdk/server/auth/errors.js";
import { OAuthClientMetadataSchema, type OAuthClientInformationFull } from "@modelcontextprotocol/sdk/shared/auth.js";

const TIMEOUT_MS = 3000;
const MAX_BYTES = 16 * 1024;

const reserved = new BlockList();
for (const [net, bits] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24],
  ["192.0.2.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 3],
] as const) reserved.addSubnet(net, bits, "ipv4");
// Teredo and 6to4 can carry a private IPv4 address inside a public-looking one.
for (const [net, bits] of [["2001::", 23], ["2001:db8::", 32], ["2002::", 16], ["3fff::", 20]] as const) reserved.addSubnet(net, bits, "ipv6");
const publicV6 = new BlockList();
publicV6.addSubnet("2000::", 3, "ipv6");

export function isPublicAddress(ip: string) {
  const version = isIP(ip);
  if (version === 4) return !reserved.check(ip, "ipv4");
  return version === 6 && publicV6.check(ip, "ipv6") && !reserved.check(ip, "ipv6");
}

export function checkDocumentUrl(raw: string): URL {
  const url = URL.canParse(raw) ? new URL(raw) : null;
  const ok = url && url.protocol === "https:" && !url.username && !url.password && !url.hash && !url.port && url.pathname !== "/" && url.href === raw;
  if (!ok) throw new InvalidClientError("The client id must be a plain https link to a JSON file");
  return url;
}

export function readDocument(raw: string, body: string): OAuthClientInformationFull {
  let json: unknown;
  try {
    json = JSON.parse(body);
  } catch {
    throw new InvalidClientError("The client's identity file is not valid JSON");
  }
  const parsed = OAuthClientMetadataSchema.safeParse(json);
  if (!parsed.success) throw new InvalidClientError("The client's identity file is missing required details");
  if ((json as { client_id?: unknown }).client_id !== raw) throw new InvalidClientError("The client's identity file does not name its own link as the client id");
  return { ...parsed.data, client_id: raw };
}

/** Fetches a link chosen by a stranger, so it may only ever reach a public https address. */
export async function fetchClientDocument(raw: string): Promise<OAuthClientInformationFull> {
  const url = checkDocumentUrl(raw);
  const host = url.hostname.replace(/^\[|\]$/g, "");
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  let body: string;
  try {
    const timedOut = new Promise<never>((_, no) => signal.addEventListener("abort", () => no(new Error("it took too long"))));
    const addresses = isIP(host) ? [{ address: host, family: isIP(host) }] : await Promise.race([lookup(host, { all: true }), timedOut]);
    if (!addresses.length || !addresses.every((a) => isPublicAddress(a.address))) throw new Error("it is not on the public internet");
    const { address, family } = addresses[0]!;
    body = await new Promise<string>((done, fail) => {
      const req = request(url, {
        signal,
        headers: { accept: "application/json" },
        // Connect to the address that was checked, so a second DNS answer cannot swap it.
        lookup: (_host, options, cb) => (options.all ? cb(null, [{ address, family }]) : cb(null, address, family)),
      }, (res) => {
        // Node does not follow redirects, so anything but 200 is refused here.
        if (res.statusCode !== 200) return void (req.destroy(), fail(new Error(`it answered with status ${res.statusCode}`)));
        const chunks: Buffer[] = [];
        let size = 0;
        res.on("data", (c: Buffer) => {
          size += c.length;
          if (size > MAX_BYTES) return void (req.destroy(), fail(new Error("it is too large")));
          chunks.push(c);
        });
        res.on("end", () => done(Buffer.concat(chunks).toString("utf8")));
        res.on("error", fail);
      });
      req.on("error", fail);
      req.end();
    });
  } catch (e) {
    throw new InvalidClientError(`Could not read the client's identity file: ${signal.aborted ? "it took too long" : (e as Error).message}`);
  }
  return readDocument(raw, body);
}
