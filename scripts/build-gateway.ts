/**
 * What `@veynode/gateway` has, into the folder that is named: a gateway of one's own, built, for `deploy/`. A template
 * there is only a few lines that install it, as whoever deploys one gets a copy of that folder alone.
 *
 *     server.js      with Bun, in a container
 *     cloudflare.js  the Worker
 *     web            the app, as `bun run --cwd apps/web build` has made it
 */
import { cpSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { $ } from "bun";

import { asGateway } from "../apps/node/src/server/web";

const ROOT = resolve(import.meta.dir, "..");
const [out] = process.argv.slice(2);
if (!out) throw new Error("bun scripts/build-gateway.ts <folder>");
const to = resolve(out);

const minify = ["--minify-syntax", "--minify-whitespace"];
await $`bun build ${ROOT}/apps/node/src/main/gateway-program.ts --target bun ${minify} --outfile ${to}/server.js`.quiet();
const worker = ["--external", "cloudflare:*", "--external", "node:*", "--conditions", "workerd"];
await $`bun build ${ROOT}/apps/relay-cf/src/index.ts --target browser ${worker} ${minify} --outfile ${to}/cloudflare.js`.quiet();

const web = join(to, "web");
cpSync(join(ROOT, "apps/web/dist/client"), web, { recursive: true });
for (const name of readdirSync(web, { recursive: true, encoding: "utf8" })) {
  if (!name.endsWith(".html")) continue;
  const file = Bun.file(join(web, name));
  await file.write(asGateway(await file.text()));
}
// Cloudflare sends the files itself, with what this says.
const policy = (await Bun.file(join(web, "gateway-policy")).text()).trim();
const headers = [
  `Content-Security-Policy: ${policy}`,
  "X-Content-Type-Options: nosniff",
  "Referrer-Policy: no-referrer",
  "X-Robots-Tag: noindex",
  "Strict-Transport-Security: max-age=31536000",
  // Else Cloudflare writes the script of its statistics into the pages, where the policy stops it.
  "Cache-Control: public, max-age=0, must-revalidate, no-transform",
];
// Cloudflare compresses nothing that has `no-transform`, so scripts and styles go without it.
const immutable = ["/assets/*", "  ! Cache-Control", "  Cache-Control: public, max-age=31536000, immutable"];
// A longer line it leaves out, and then nothing holds the page to its policy.
if (headers.some((line) => line.length > 1990)) throw new Error("The policy is too long for Cloudflare");
await Bun.write(join(web, "_headers"), ["/*", ...headers.map((one) => `  ${one}`), ...immutable, ""].join("\n"));
