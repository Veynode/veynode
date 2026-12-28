/**
 * Puts the programs that are not ours beside the compiled node: agent-desktop, for computer use, agent-browser, for web
 * pages, the engine of screen-relay, for the desktop, and what speaks WebRTC. What only one system has is in its `bring-for-<system>.ts`:
 * here it would be a new runtime for all of them (runtime-version.ts).
 * `bun scripts/bring-programs.ts <dist>`, after the node itself is built there.
 *
 * With `VEYNODE_SIGN_IDENTITY`, a "Developer ID Application" certificate in the keychain, it signs them all and the node.
 */
import { chmodSync, cpSync, existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";

import { bringForLinux } from "./bring-for-linux";
import { bringForMac } from "./bring-for-mac";
import { bringForWindows } from "./bring-for-windows";
import { buildScreenRelay } from "./build-screen-relay";
import { download } from "./download";

const dist = resolve(process.argv[2] ?? "");
/** The kind of computer it is for, as in `VEYNODE_TARGET=bun-linux-x64-baseline`. */
const kind =
  process.env.VEYNODE_TARGET?.replaceAll(/^bun-|-baseline$/g, "").replace("windows", "win32") ||
  `${process.platform}-${process.arch}`;
const end = kind.startsWith("win32-") ? ".exe" : "";

const from = join(import.meta.dir, "../apps/node/node_modules/agent-desktop");
const to = join(dist, "computer");
rmSync(to, { recursive: true, force: true });
mkdirSync(to, { recursive: true });
/** What it is called in its package, and what it looks for beside itself. */
const programs = [
  [`agent-desktop-${kind}${end}`, `agent-desktop${end}`],
  [`agent-desktop-macos-helper-${kind}`, "agent-desktop-macos-helper"],
  [`agent-desktop-linux-clipboard-owner-${kind}`, "agent-desktop-linux-clipboard-owner"],
] as const;
for (const [name, called] of programs) {
  const program = join(from, "bin", name);
  if (!existsSync(program)) continue;
  cpSync(program, join(to, called));
  chmodSync(join(to, called), 0o755);
}
if (!existsSync(join(to, `agent-desktop${end}`)))
  console.warn(`No computer use on ${kind}: agent-desktop has no program for it`);

const browser = join(dist, "browser");
rmSync(browser, { recursive: true, force: true });
mkdirSync(browser, { recursive: true });
await Bun.write(join(browser, `agent-browser${end}`), await agentBrowser());
chmodSync(join(browser, `agent-browser${end}`), 0o755);
cpSync(join(import.meta.dir, "../apps/node/node_modules/agent-browser/skill-data"), join(browser, "skills"), {
  recursive: true,
  dereference: true,
});

const direct = join(dist, "direct");
rmSync(direct, { recursive: true, force: true });
mkdirSync(direct, { recursive: true });
/** How a browser gets here without the relay: apps/node/src/server/dial.ts loads it. */
await Bun.write(
  join(direct, "node_datachannel.node"),
  await fileOf(
    `@node-datachannel/${kind}${kind.startsWith("linux-") ? "-gnu" : end ? "-msvc" : ""}`,
    "node_datachannel.node",
  ),
);

function agentBrowser(): Promise<Blob> {
  // For Windows there is one kind, which also runs on an ARM processor.
  const its = end ? "win32-x64-msvc" : `${kind}${kind.startsWith("linux-") ? "-gnu" : ""}`;
  return fileOf(`@agent-browser/cli-${its}`, `bin/agent-browser${end}`);
}

/**
 * A file of the package for that kind of computer. Bun installs only the one for this computer, so it comes from npm, as
 * bun.lock has its sum.
 */
async function fileOf(name: string, file: string): Promise<Blob> {
  const lock = readFileSync(join(import.meta.dir, "../bun.lock"), "utf8");
  const [, version, sum] = lock.match(new RegExp(`"${name}": \\["${name}@([^"]+)", "", .*"sha512-([^"]+)"\\]`)) ?? [];
  if (!version || !sum) throw new Error(`bun.lock has no ${name}`);
  const response = await download(`https://registry.npmjs.org/${name}/-/${name.split("/")[1]}-${version}.tgz`);
  const bytes = await response.bytes();
  if (new Bun.CryptoHasher("sha512").update(bytes).digest("base64") !== sum)
    throw new Error(`${name} is not what bun.lock says`);
  const program = (await new Bun.Archive(bytes).files()).get(`package/${file}`);
  if (!program) throw new Error(`${name} has no ${file}`);
  return program;
}

/** A version to give away has all there is. Who builds only for this computer needs no Zig, unless it is a Mac. */
const isWhole = process.platform === "darwin" || !!process.env.VEYNODE_TARGET;
if (isWhole) await buildScreenRelay(join(dist, "screen-relay"), kind);
else console.warn("No engine for the desktop: `screen-relay install` makes one");

if (kind.startsWith("darwin-")) await bringForMac(dist);
else if (isWhole && end) await bringForWindows(dist, kind);
else if (isWhole) await bringForLinux(dist, kind);
