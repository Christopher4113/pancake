import { fileURLToPath } from "node:url";
import { createApp } from "./app.ts";
import { State } from "./state.ts";

const app = createApp({ state: new State(fileURLToPath(new URL("../data/state.json", import.meta.url))) });
// "localhost" can mean either address, depending on the client. Nothing outside this computer can connect.
for (const host of ["127.0.0.1", "::1"]) {
  app.listen(8788, host, (e?: Error) => {
    if (!e) return console.log(`Match check server on ${host}, port 8788`);
    console.error(e.message);
    if (host === "127.0.0.1") process.exit(1);
  });
}
