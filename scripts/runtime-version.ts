/**
 * The version of what is the same in most releases: Bun with the start of `runtime.ts`, and the programs that
 * `bring-programs.ts` puts beside it. It is the sum of all they are made from, so another one comes by itself with the
 * first change to any of that, and what npm has under it needs no building.
 */
import { join, relative, resolve } from "node:path";

import { scripts } from "../apps/node/package.json";
import lock from "../bun.lock";

const ROOT = resolve(import.meta.dir, "..");
/** Raise it for what the sum does not see: another Zig in release.yml, or a certificate for the Mac's programs. */
const REVISION = 1;
/** What only one system has begins there: a change to it is no new runtime for the others. */
const OWN: Record<string, string> = {
  darwin: "scripts/bring-for-mac.ts",
  linux: "scripts/bring-for-linux.ts",
  win32: "scripts/bring-for-windows.ts",
};
/** Their licences go along, and the packages have their programs in them. */
const PROGRAMS = /^(agent-desktop|agent-browser|@agent-browser\/.*|node-datachannel|@node-datachannel\/.*)$/;

/** The scripts it is made by, each with those it imports and without its comments. */
async function sources() {
  const entrypoints = ["runtime", "bring-programs"].map((name) => join(import.meta.dir, `${name}.ts`));
  const { metafile } = await Bun.build({ entrypoints, target: "bun", packages: "external", metafile: true });
  const transpiler = new Bun.Transpiler({ loader: "ts", target: "bun", minifyWhitespace: true });
  const own = (path: string) => relative(ROOT, resolve(path)).replaceAll("\\", "/");
  const files = Object.entries(metafile!.inputs).filter(([path]) => own(path).startsWith("scripts/"));
  return new Map(
    await Promise.all(
      files.map(async ([path, { imports }]) => {
        const code = transpiler.transformSync(await Bun.file(path).text());
        return [own(path), { code, imports: imports.map((one) => own(one.path)) }] as const;
      }),
    ),
  );
}

const made = sources();

/** Those that count for a system, by name. */
export async function scriptsFor(system: string): Promise<[name: string, code: string][]> {
  const all = await made;
  const others = Object.values(OWN).filter((file) => file !== OWN[system]);
  const found = new Set(["scripts/runtime.ts", "scripts/bring-programs.ts"]);
  // It grows while it is gone through.
  for (const file of found)
    for (const one of all.get(file)!.imports) if (all.has(one) && !others.includes(one)) found.add(one);
  return [...found].toSorted().map((file) => [file.replace(/^scripts\/|\.ts$/g, ""), all.get(file)!.code]);
}

/** `kind`: of computer, such as `linux-x64`. npm takes it for a version before the first, which nobody gets by itself. */
export async function runtimeVersion(kind: string): Promise<string> {
  const [system = ""] = kind.split("-");
  const from = [
    ...[REVISION, kind, Bun.version, scripts["build:runtime"]],
    await scriptsFor(system),
    Object.entries(lock.packages as Record<string, unknown>).filter(([name]) => PROGRAMS.test(name)),
  ];
  const sum = new Bun.CryptoHasher("sha256").update(JSON.stringify(from)).digest("hex");
  return `0.0.0-runtime.s${sum.slice(0, 12)}`;
}
