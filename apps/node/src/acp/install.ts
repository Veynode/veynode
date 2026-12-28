import { chmodSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve, sep } from "node:path";

import { isInside } from "../bench/file";
import { unzip } from "../bench/web/unzip";
import { addPackage, INSTALL_MS, npm } from "../mcp/npm-package";
import { answerOf, find, isWindows, ofWindows } from "../programs";
import type { InstalledProgram } from "../store/added-agents";
import { answerFrom, bytesAt } from "../store/download";
import { whole } from "../store/held";
import type { Download } from "./registry";

type Package = { bin?: string | Record<string, string>; engines?: { node?: string } };

/** What `npx` would start of it. */
function scriptOf({ bin }: Package, name: string): string | undefined {
  if (typeof bin === "string") return bin;
  // Several names may be for one script.
  const [script, ...others] = new Set(Object.values(bin ?? {}));
  return bin?.[name.replace(/^@.*\//, "")] ?? (others.length === 0 ? script : undefined);
}

function inside(folder: string, path: string): string {
  const root = resolve(folder);
  const file = resolve(root, path);
  if (!file.startsWith(root + sep)) throw new Error(`${path} is not in what was downloaded`);
  return file;
}

/** Gets an agent into a folder of its own, and says how it is started from there. */
export function install(folder: string, download: Download): Promise<InstalledProgram> {
  const { args, env } = download;
  return whole(folder, async (at): Promise<InstalledProgram> => {
    if (download.kind === "npm") {
      const { name, version } = download;
      await addPackage(at, name, version);
      const root = join("node_modules", name);
      const about = JSON.parse(readFileSync(join(at, root, "package.json"), "utf8")) as Package;
      const script = scriptOf(about, name);
      if (script === undefined) throw new Error(`npm's ${name} has no program`);
      const file = inside(at, join(root, script));
      if (!(await isInside(file, at))) throw new Error(`${script} is not in what was downloaded`);
      return { kind: "script", file: join(root, script), args, env, node: about.engines?.node };
    }
    const bytes = await bytesAt(new URL(download.url));
    if (new Bun.CryptoHasher("sha256").update(bytes).digest("hex") !== download.sha256)
      throw new Error("What was downloaded is not what the registry of agents says");
    const program = inside(at, download.program);
    if (isPacked(bytes)) await unpack(at, bytes);
    else {
      mkdirSync(dirname(program), { recursive: true });
      writeFileSync(program, bytes);
    }
    if (!existsSync(program) || !(await isInside(program, at)))
      throw new Error(`${download.program} is not in what was downloaded`);
    chmodSync(program, 0o755);
    return { kind: "program", file: download.program, args, env };
  });
}

const startsWith = (bytes: Uint8Array, text: string) =>
  Buffer.from(bytes.subarray(0, text.length)).equals(Buffer.from(text, "latin1"));
const isZip = (bytes: Uint8Array) => startsWith(bytes, "PK\x03\x04");
/** zip, gzip and bzip2. Some are the program itself. */
const isPacked = (bytes: Uint8Array) => isZip(bytes) || startsWith(bytes, "\x1f\x8b") || startsWith(bytes, "BZh");

async function unpack(at: string, bytes: Uint8Array): Promise<void> {
  if (isZip(bytes)) return await unzip(bytes, at);
  const archive = join(at, ".archive");
  writeFileSync(archive, bytes);
  const command = [isWindows ? ofWindows("tar.exe") : "tar", "-xf", archive, "-C", at];
  const said = await answerOf(command, process.env, INSTALL_MS);
  rmSync(archive);
  if (said?.code !== 0)
    throw new Error(
      `What was downloaded could not be unpacked: ${said?.text.trim() || "tar is missing or did not end as it should"}`,
    );
}

type Published = { dist?: { unpackedSize?: number }; optionalDependencies?: Record<string, string> };

const publishedAs = async (name: string, version: string, signal: AbortSignal) =>
  (await (await answerFrom(new URL(`${npm()}/${name}/${version}`), { signal })).json()) as Published;

/** How large it is on the disk without what it shares with others, or on the way for a single file. */
export async function sizeOf(download: Download): Promise<number | null> {
  const signal = AbortSignal.timeout(10_000);
  try {
    if (download.kind === "file") {
      const { ok, headers } = await answerFrom(new URL(download.url), { method: "HEAD", signal });
      return (ok && Number(headers.get("content-length"))) || null;
    }
    const { dist, optionalDependencies = {} } = await publishedAs(download.name, download.version, signal);
    // Of some the package only starts the program, which is in one for each kind of computer.
    const programs = Object.entries(optionalDependencies).filter(
      ([name, version]) =>
        name.startsWith(`${download.name}-`) &&
        name.endsWith(`${process.platform}-${process.arch}`) &&
        /^\d/.test(version),
    );
    const parts = await Promise.all(programs.map(([name, version]) => publishedAs(name, version, signal)));
    const sizes = [dist, ...parts.map((part) => part.dist)].map((one) => one?.unpackedSize);
    return sizes.reduce<number>((sum, size) => sum + (size ?? 0), 0) || null;
  } catch {
    return null;
  }
}

/**
 * What runs a script made for Node: the person's own Node when it is one the script works with, or else Bun as its makers
 * publish it. Not this program, though it is Bun: a script that starts itself again would start Veynode.
 */
export async function runtimeFor(folder: string, node: string | undefined): Promise<string> {
  const own = find("node");
  const version = own && /\d+\.\d+\.\d+/.exec((await answerOf([own, "--version"], process.env, 3000))?.text ?? "")?.[0];
  if (own && version && (node === undefined || Bun.semver.satisfies(version, node))) return own;
  return await bun(folder);
}

let coming: Promise<string> | undefined;

function bun(folder: string): Promise<string> {
  const name = `@oven/bun-${isWindows ? "windows" : process.platform}-${process.arch === "arm64" ? "aarch64" : process.arch}`;
  const at = join(folder, Bun.version);
  const file = join(at, "node_modules", name, isWindows ? "bin/bun.exe" : "bin/bun");
  if (existsSync(file)) return Promise.resolve(file);
  coming ??= whole(at, (part) => addPackage(part, name, Bun.version))
    .then(() => {
      chmodSync(file, 0o755);
      return file;
    })
    .finally(() => (coming = undefined));
  return coming;
}
