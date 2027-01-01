import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import type { OAuthClientInformationFull } from "@modelcontextprotocol/sdk/shared/auth.js";
import type { Row } from "./score.ts";
import type { HowIdentified, SetId } from "./types.ts";

export interface Connection {
  id: string;
  clientId: string;
  name: string;
  how: HowIdentified;
  connectedAt: number;
  lastTool: string | null;
  lastUsedAt: number | null;
  accessHash: string;
  accessExpires: number;
  refreshHash: string;
  refreshExpires: number;
}

export interface Submission {
  id: string;
  agent: string;
  set: SetId;
  rows: Row[];
  at: number;
}

interface Data {
  clients: Record<string, OAuthClientInformationFull>;
  connections: Connection[];
  submissions: Submission[];
}

/** Registered clients, token hashes and submitted answers, kept in one JSON file so a restart loses nothing. */
export class State {
  data: Data = { clients: {}, connections: [], submissions: [] };

  constructor(private file: string) {
    try {
      this.data = JSON.parse(readFileSync(file, "utf8"));
    } catch (e) {
      // A damaged file should stop the server, not be silently replaced.
      if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw new Error(`Could not read ${file}: ${(e as Error).message}`);
    }
  }

  save() {
    mkdirSync(dirname(this.file), { recursive: true });
    writeFileSync(`${this.file}.tmp`, JSON.stringify(this.data, null, 2));
    renameSync(`${this.file}.tmp`, this.file);
  }
}
