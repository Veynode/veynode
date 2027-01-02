/** How the programs that come with Veynode are made of the C, C++ or Objective-C in the scripts beside this one. */
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

function zig(): string {
  const found = Bun.which("zig@0.15") ?? Bun.which("zig");
  if (!found) throw new Error("This needs Zig: brew install zig@0.15");
  return found;
}

/** `target`: as Zig calls it. `how`: what this one needs besides what all do. */
export async function compileWithZig(
  program: string,
  source: string,
  target: string,
  { how = [], libraries = [], isCpp = false }: { how?: string[]; libraries?: string[]; isCpp?: boolean } = {},
): Promise<void> {
  const file = `${program}.${isCpp ? "cpp" : "c"}`;
  mkdirSync(dirname(program), { recursive: true });
  writeFileSync(file, source);
  const all = ["-Os", "-s", "-Wall", "-Werror", ...how, "-o", program, file, ...libraries.map((name) => `-l${name}`)];
  await Bun.$`${zig()} ${isCpp ? "c++" : "cc"} -target ${target} ${all}`;
  rmSync(file);
}

/** What takes its words in UTF-16 begins at `wmain`, and what has no console is of the subsystem `windows`. */
export const WIDE = "-municode";
export const NO_CONSOLE = "-Wl,--subsystem,windows";

/** `kind`: x64 or arm64, or with the system before it, as win32-x64. */
export async function compileForWindows(
  program: string,
  source: string,
  kind: string,
  more?: Parameters<typeof compileWithZig>[3],
): Promise<void> {
  await compileWithZig(program, source, `${kind.endsWith("arm64") ? "aarch64" : "x86_64"}-windows-gnu`, more);
  rmSync(program.replace(/\.exe$/, ".pdb"), { force: true });
}

/** For both kinds of Mac, and signed. `least`: the oldest macOS that takes it. */
export async function compileForMac(
  program: string,
  source: string,
  { frameworks, identity, least = "13.0" }: { frameworks: string[]; identity: string; least?: string },
): Promise<void> {
  const file = `${program}.m`;
  mkdirSync(dirname(program), { recursive: true });
  writeFileSync(file, source);
  const linked = frameworks.flatMap((name) => ["-framework", name]);
  await Bun.$`xcrun clang -Os -Wall -Werror -fobjc-arc -arch arm64 -arch x86_64 -mmacosx-version-min=${least} ${linked} -o ${program} ${file}`;
  rmSync(file);
  await signForMac(program, identity);
}

/** `identity`: the certificate to sign it with, or "-" for none. */
export async function signForMac(path: string, identity: string, more: string[] = []): Promise<void> {
  // Only Apple's time makes it good for notarization. A signature of nobody's cannot have it.
  const time = identity === "-" ? "--timestamp=none" : "--timestamp";
  await Bun.$`codesign --force --options runtime ${time} --sign ${identity} ${more} ${path}`.quiet();
}
