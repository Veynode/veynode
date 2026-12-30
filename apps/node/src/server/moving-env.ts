import type { EnvChange, Params } from "@veynode/protocol";
import {
  chmodSync,
  copyFileSync,
  existsSync,
  lstatSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { basename, dirname, join, relative, resolve } from "node:path";

import { ask, git } from "./moving-git";

/** Where programs look for what differs from computer to computer, such as keys. */
const ENV = /^(?:\.env|\.dev\.vars)(?:\..+)?$/;
const MOST_FILES = 50;
const MOST_BYTES = 256 * 1024;

/** What there is instead of a hash: nothing, or something that is no small file. */
const NONE = "-";
const OTHER = "?";

/** Those that Git ignores, so that they do not come with the commits. Not those in a folder that it ignores whole. */
export async function envFilesOf(top: string): Promise<string[]> {
  const ignored = await git(top, ["ls-files", "-z", "--others", "--ignored", "--exclude-standard", "--directory"]);
  return ignored
    .split("\0")
    .filter((path) => ENV.test(basename(path)) && !path.endsWith("/") && isSmallFile(join(top, path)))
    .slice(0, MOST_FILES);
}

const isSmallFile = (path: string) => {
  const there = lstatSync(path, { throwIfNoEntry: false });
  return there?.isFile() === true && there.size <= MOST_BYTES;
};

const hashOf = (data: Uint8Array | string) => new Bun.CryptoHasher("sha256").update(data).digest("hex");

function hashAt(top: string, path: string): string {
  const file = join(top, path);
  if (!lstatSync(file, { throwIfNoEntry: false })) return NONE;
  return isSmallFile(file) && isIn(top, dirname(file)) ? hashOf(readFileSync(file)) : OTHER;
}

/** What is in these, as hashes. Not of others than env files: another computer asks. */
export const hashesOf = (top: string, paths: string[]): Record<string, string> =>
  Object.fromEntries(paths.flatMap((path) => (ENV.test(basename(path)) ? [[path, hashAt(top, path)]] : [])));

/** How one is here and `there`, and what the two had when they were the same last. */
export type EnvDifference = EnvChange & { here: string; there: string; was: string | undefined };

/**
 * What there would be to say before a chat goes back. Nothing of those that only changed there, or that never were the
 * same: that is how the person has them. `was`: what is known of the last time.
 */
export function envDifferences(
  here: Record<string, string>,
  there: Record<string, string>,
  was: Record<string, string> = {},
): EnvDifference[] {
  return Object.entries(here).flatMap(([path, own]): EnvDifference[] => {
    const other = there[path] ?? NONE;
    const base = was[path];
    const known = { path, here: own, there: other, was: base };
    if (own === other || own === base || own === OTHER || other === OTHER) return [];
    if (base === undefined) return other === NONE ? [{ ...known, is: "new" }] : [];
    return [{ ...known, is: other === base || other === NONE ? "changed" : "both" }];
  });
}

/** What the person has been told once does not ask again, as long as neither changes. */
export const envKey = ({ here, there }: Pick<EnvDifference, "here" | "there">): string => `${here} ${there}`;

type SentEnv = Params<"session/take">["env"];

/** All there are, with what is in those the person wants to come along. `over`: the ones there that they replace. */
export function envToGive(
  top: string,
  hashes: Record<string, string>,
  wanted: string[],
  { over = {}, was = {} }: { over?: Record<string, string>; was?: Record<string, string> | undefined } = {},
): SentEnv {
  return Object.entries(hashes).map(([path, hash]) => {
    const known = { path, hash, ...(was[path] !== undefined && { was: was[path] }) };
    if (!wanted.includes(path)) return known;
    const data = readFileSync(join(top, path));
    // What was compared is what goes.
    if (hashOf(data) !== hash) throw new Error(`${path} has just changed. Move the chat again.`);
    const old = over[path];
    return { ...known, data: data.toString("base64"), ...(old !== undefined && old !== NONE && { over: old }) };
  });
}

/** What both have now, or had when they were the same last. */
export const envInCommon = (top: string, env: SentEnv): Record<string, string> =>
  Object.fromEntries(
    env.flatMap(({ path, hash, was }) => {
      const common = hashAt(top, path) === hash ? hash : was;
      return common === undefined ? [] : [[path, common]];
    }),
  );

/** Fails when one that is to be replaced is not the one any more that the person was asked about. */
export function mustBeAsAsked(top: string, env: SentEnv): void {
  for (const { path, over } of env)
    if (over !== undefined && hashAt(top, path) !== over)
      throw new Error(`${path} has changed there since. Look at it there, and move the chat again.`);
}

/**
 * Gives those that are not there after that, or not as they were to be. One that is there stays as it is, unless the
 * person said of just that one that it is to be replaced.
 */
export async function putEnv(top: string, files: SentEnv): Promise<{ left: string[]; undo: () => void }> {
  const left: string[] = [];
  const undoes: (() => void)[] = [];
  for (const { path, data, over } of files) {
    const file = join(top, path);
    if (over === undefined && existsSync(file)) continue;
    const undo = data === undefined ? undefined : await put(top, path, data, over).catch(() => undefined);
    if (undo) undoes.push(undo);
    else left.push(over === undefined ? path : changesIn(path));
  }
  return { left, undo: () => undoes.forEach((undo) => undo()) };
}

/** Of one that is there, but as it was before. */
export const changesIn = (path: string): string => `the changes in ${path}`;

/** Gives how to undo it. Undefined: it cannot be there. */
async function put(top: string, path: string, data: string, over?: string): Promise<(() => void) | undefined> {
  const file = join(top, path);
  if (!ENV.test(basename(path)) || !isIn(top, dirname(file))) return undefined;
  // Else the next commit there would have the keys in it.
  if ((await ask(top, ["check-ignore", "--quiet", "--", path])).code !== 0) return undefined;
  const bytes = Buffer.from(data, "base64");
  if (over === undefined) {
    writeFileSync(file, bytes, { flag: "wx", mode: 0o600 });
    return () => rmSync(file, { force: true });
  }
  const aside = resolve(top, (await git(top, ["rev-parse", "--git-path", `veynode-${crypto.randomUUID()}`])).trim());
  const old = readFileSync(file);
  if (hashAt(top, path) !== over || hashOf(old) !== over) return undefined;
  const { mode } = lstatSync(file);
  replace(file, bytes, mode, aside);
  return () => replace(file, old, mode, aside);
}

/** All of it or nothing. `aside`: where Git never looks for files, on the way. */
function replace(file: string, bytes: Uint8Array, mode: number, aside: string): void {
  try {
    writeFileSync(aside, bytes, { flag: "wx", mode: 0o600 });
    chmodSync(aside, mode & 0o777);
    renameSync(aside, file);
  } finally {
    rmSync(aside, { force: true });
  }
}

/** Where it really is: a link may lead out of the repository. */
function isIn(top: string, folder: string): boolean {
  if (!existsSync(folder)) return false;
  const way = relative(realpathSync(top), realpathSync(folder));
  return way === "" || (!way.startsWith("..") && join(top, way) !== way);
}

const INSTALLS: [lock: string, command: string][] = [
  ["bun.lock", "bun install"],
  ["bun.lockb", "bun install"],
  ["pnpm-lock.yaml", "pnpm install"],
  ["yarn.lock", "yarn install"],
  ["package-lock.json", "npm install"],
  ["uv.lock", "uv sync"],
  ["poetry.lock", "poetry install"],
  ["Gemfile.lock", "bundle install"],
  ["composer.lock", "composer install"],
];

/** What gets the packages a project is made of, by the lock file in the folder of the chat or the nearest one above it. */
export const installOf = (top: string, within: string): string | undefined => lockOf(top, within)?.command;

/**
 * Puts the lock file back as it is now: another version of the program that installs may write it anew, and nobody has
 * changed the project. `kept`: a file for it, beside the project, for when this node ends before.
 */
export function keepLock(top: string, within: string, kept?: string): () => void {
  const file = lockOf(top, within)?.file;
  if (file === undefined) return () => {};
  if (kept === undefined) {
    const was = readFileSync(file);
    return () => {
      if (existsSync(file) && !readFileSync(file).equals(was)) writeFileSync(file, was);
    };
  }
  // One that is there is of a time that was cut off, and what lies in the project may be half way by now.
  if (!existsSync(kept)) copyFileSync(file, kept);
  const was = readFileSync(kept);
  return () => {
    if (!existsSync(file) || !readFileSync(file).equals(was)) writeFileSync(file, was);
    rmSync(kept, { force: true });
  };
}

/** Where it is written which packages a project wants. */
const WANTS = ["package.json", "pnpm-workspace.yaml", "pyproject.toml", "Gemfile", "composer.json"];

/** What the packages in a repository are chosen by: while it is the same, nobody has added or taken away one. */
export async function wantsOf(top: string): Promise<string> {
  const names = WANTS.map((name) => `:(glob)**/${name}`);
  const files = await git(top, ["ls-files", "-z", "--cached", "--others", "--exclude-standard", "--", ...names]);
  const all = [...new Set(files.split("\0").filter(Boolean))].toSorted();
  return hashOf(all.map((path) => `${path} ${hashAt(top, path)}\n`).join(""));
}

/** The same with what is in that file, to see whether it is another one. */
export function lockKeyOf(top: string, within: string): string | undefined {
  const lock = lockOf(top, within);
  return lock && `${lock.command} ${hashOf(readFileSync(lock.file))}`;
}

function lockOf(top: string, within: string): { file: string; command: string } | undefined {
  for (let at = join(top, within); ; at = dirname(at)) {
    const found = INSTALLS.find(([lock]) => existsSync(join(at, lock)));
    if (found) return { file: join(at, found[0]), command: found[1] };
    if (relative(top, at) === "" || dirname(at) === at) return undefined;
  }
}
