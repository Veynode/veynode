import { existsSync, lstatSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { basename, dirname, join, relative } from "node:path";

import { ask, git } from "./moving-git";

/** Where programs look for what differs from computer to computer, such as keys. */
const ENV = /^(?:\.env|\.dev\.vars)(?:\..+)?$/;
const MOST_FILES = 50;
const MOST_BYTES = 256 * 1024;

/** Of a repository, by its path in it. Without `data`, in base64, it stays where it is. */
export type EnvFile = { path: string; data?: string | undefined };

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

/** All there are, with what is in those the person wants to come along. */
export const envToGive = async (top: string, wanted: string[]): Promise<EnvFile[]> =>
  (await envFilesOf(top)).map((path) => ({
    path,
    ...(wanted.includes(path) && { data: readFileSync(join(top, path)).toString("base64") }),
  }));

/** Gives those that are not there after that. One that is there stays as it is. */
export async function putEnv(top: string, files: EnvFile[]): Promise<string[]> {
  const left: string[] = [];
  for (const { path, data } of files) {
    if (existsSync(join(top, path))) continue;
    if (data === undefined || !(await put(top, path, data).catch(() => false))) left.push(path);
  }
  return left;
}

async function put(top: string, path: string, data: string): Promise<boolean> {
  const file = join(top, path);
  if (!ENV.test(basename(path)) || !isIn(top, dirname(file))) return false;
  // Else the next commit there would have the keys in it.
  if ((await ask(top, ["check-ignore", "--quiet", "--", path])).code !== 0) return false;
  writeFileSync(file, Buffer.from(data, "base64"), { flag: "wx", mode: 0o600 });
  return true;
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
export function installOf(top: string, within: string): string | undefined {
  for (let at = join(top, within); ; at = dirname(at)) {
    const found = INSTALLS.find(([lock]) => existsSync(join(at, lock)));
    if (found) return found[1];
    if (relative(top, at) === "" || dirname(at) === at) return undefined;
  }
}
