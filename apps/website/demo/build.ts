/** Builds the app for the frames of the page, into dist/demo, of what is committed: `bun demo/build.ts [commit]`. */
import { $ } from "bun";
import { tmpdir } from "node:os";
import { resolve } from "node:path";

import { buildApp } from "./app";

const out = resolve(import.meta.dir, "../dist/demo");
await buildApp({ out, inside: tmpdir(), commit: process.argv[2] ?? "HEAD" });
console.log(await $`du -sh ${out}`.text());
