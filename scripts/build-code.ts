/**
 * Builds the code of the node, which runs on the program of `runtime.ts`: `bun scripts/build-code.ts <folder>`, after
 * `bun run build` of the web app. The same for every kind of computer: `main.js` with what it loads later,
 * the page in `client`, the adapters of the agents, and what Electron runs. Of Git it only has the name of its package, and
 * from which version on it understands that.
 */
import { cpSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";

import { version } from "../apps/git/package.json";
import { buildWindow } from "./build-window";

const APPS = resolve(import.meta.dir, "../apps");
const out = resolve(process.argv[2]!);
rmSync(out, { recursive: true, force: true });
const COMMIT = process.env.VEYNODE_BUILD_COMMIT;
await Bun.build({
  entrypoints: [join(APPS, "node/src/main.ts")],
  outdir: out,
  target: "bun",
  // The one that runs the terminals lives for days and loads little of it: see main.ts.
  splitting: true,
  minify: { syntax: true, whitespace: true },
  define: {
    "process.env.VEYNODE_BUILD_COMMIT": JSON.stringify(COMMIT) ?? "undefined",
    // In one word: `release.ts try` raises Veynode's version wherever it stands by itself.
    "process.env.VEYNODE_GIT_APP": JSON.stringify(`@veynode/git-mcp-app@^${version}`),
  },
});
cpSync(join(APPS, "web/dist/client"), join(out, "client"), { recursive: true });
// The code of a version is one for all systems, and only a Mac can make that icon.
await buildWindow(join(out, "window"), false);
await Bun.$`bun ${join(import.meta.dir, "build-claude-adapter.ts")} ${join(out, "adapters")}`;
const codex = join(APPS, "node/node_modules/@agentclientprotocol/codex-acp/dist/index.js");
await Bun.$`bun build ${codex} --target bun --minify --keep-names --banner ${"delete process.env.BUN_BE_BUN;"} --outfile ${join(out, "adapters/codex.js")}`.quiet();
