import { readGateway } from "@veynode/link";
import { existsSync } from "node:fs";
import { join } from "node:path";

import { serveGateway } from "./gateway";

/**
 * A gateway and nothing else, for a container (`deploy/docker`). No agent, terminal or desktop is in it.
 */
const env = process.env;
const given = env.VEYNODE_GATEWAY_URL;
if (!given) throw new Error("Say where others reach it: VEYNODE_GATEWAY_URL=https://gateway.example.com");
const url = readGateway(given);
const web = [join(import.meta.dir, "web"), join(process.cwd(), "node_modules/@veynode/gateway/web")];
const gateway = serveGateway({
  port: Number(env.PORT ?? 11480),
  host: env.VEYNODE_ACCOUNT_HOST ?? "0.0.0.0",
  url,
  isOpen: env.VEYNODE_ACCOUNT_OPEN_SIGNUP === "1",
  trustsProxy: env.VEYNODE_ACCOUNT_TRUST_PROXY === "1",
  home: env.VEYNODE_GATEWAY_DATA ?? "data",
  web: web.find((folder) => existsSync(folder)),
});
console.log(`Your gateway runs: ${url}`);

for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => void gateway.stop().then(() => process.exit(0)));
