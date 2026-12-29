/**
 * The chat of packages/keyboard/demo, into apps/website/dist/keyboard: the website has it at /keyboard/chat. It is made
 * here since the website itself takes nothing from that package. `bun run demo` of the website runs it.
 */
import { rmSync } from "node:fs";
import { resolve } from "node:path";

const ROOT = resolve(import.meta.dir, "..");
const out = resolve(ROOT, "apps/website/dist/keyboard");

rmSync(out, { recursive: true, force: true });
await Bun.build({
  entrypoints: [resolve(ROOT, "packages/keyboard/demo/chat.html")],
  outdir: out,
  publicPath: "/keyboard/",
  minify: true,
});
