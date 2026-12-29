import type { PackedProject, Params, ProjectAbout } from "@veynode/protocol";
import { existsSync, mkdirSync, readdirSync, rmSync, statSync, utimesSync } from "node:fs";
import { homedir } from "node:os";
import { join, relative } from "node:path";

import { versionOf } from "../bench/file";
import { plainPath } from "../programs";
import { readJson, replaceFile } from "../store/json-file";
import { envFilesOf, envToGive, hashesOf, installOf } from "./moving-env";
import { repositoryOf } from "./moving-git";
import { changedIn } from "./project-state";
import { nameOf, packAll, packedSize } from "./setup-git";

/** So long a packed project waits for a computer that went away in the middle of it. */
const KEPT_MS = 24 * 60 * 60_000;
const TIDY_MS = 60 * 60_000;

/** Undefined for what is not in the home folder. */
function inHome(path: string, home: string): string | undefined {
  const way = relative(home, path);
  return way === "" || way.startsWith("..") || way === path ? undefined : plainPath(way);
}

/** What there is to say of the project that a folder is in, for a computer that does not have it. */
export async function aboutProject(folder: string, home = homedir()): Promise<ProjectAbout | null> {
  const repository = await repositoryOf(folder);
  if (!repository) return null;
  const { top, main, roots } = repository;
  const within = repository.within.replace(/\/$/, "");
  const how = { env: { GIT_OPTIONAL_LOCKS: "0" } };
  const [changed, env, bytes] = await Promise.all([changedIn(top, how), envFilesOf(top), packedSize(top)]);
  return {
    ...{ name: nameOf(main), path: plainPath(top), within, roots },
    ...{ fromHome: inHome(main, home), bytes, changes: changed.length, env },
    installs: installOf(top, within),
  };
}

/** The files such as `.env` of a repository, with what is in them. */
export async function envOf(folder: string): Promise<{ path: string; data: string }[]> {
  const top = (await repositoryOf(folder))?.top;
  if (top === undefined) return [];
  const paths = await envFilesOf(top);
  return envToGive(top, hashesOf(top, paths), paths).flatMap(({ path, data }) =>
    data === undefined ? [] : [{ path, data }],
  );
}

/** The projects that other computers are getting from here, each packed into one file until they have it. */
export class GivingProjects {
  readonly #folder: string;
  readonly #packing = new Map<string, Promise<PackedProject>>();
  readonly #tidying: Timer;
  readonly #stayAwake: (id: string, atWork: boolean) => void;

  constructor(home: string, stayAwake: (id: string, atWork: boolean) => void) {
    this.#folder = join(home, "given-projects");
    this.#stayAwake = stayAwake;
    this.#tidy();
    this.#tidying = setInterval(() => this.#tidy(), TIDY_MS).unref();
  }

  get isAtWork(): boolean {
    return this.#packing.size > 0;
  }

  async pack({ id, path, changes }: Params<"project/pack">): Promise<PackedProject> {
    const under = this.#packing.get(id);
    if (under) return await under;
    const packing = this.#pack(id, path, changes);
    this.#packing.set(id, packing);
    this.#stayAwake(id, true);
    try {
      return await packing;
    } finally {
      this.#packing.delete(id);
      this.#stayAwake(id, false);
    }
  }

  async #pack(id: string, path: string, changes: boolean): Promise<PackedProject> {
    const [file, about] = this.#filesOf(id);
    const kept = readJson<PackedProject>(about);
    if (kept && existsSync(file) && versionOf(statSync(file)) === kept.version) return kept;
    const top = (await repositoryOf(path))?.top;
    if (top === undefined) throw new Error("This project is not there any more, or has no commit yet");
    // Nobody else on this computer reads it.
    mkdirSync(this.#folder, { recursive: true, mode: 0o700 });
    try {
      const packed = await packAll(top, file, { id, changes });
      replaceFile(about, JSON.stringify(packed));
      return packed;
    } catch (error) {
      this.letGo(id);
      throw error;
    }
  }

  letGo(id: string): void {
    for (const file of this.#filesOf(id)) rmSync(file, { force: true });
  }

  #filesOf(id: string): [bundle: string, about: string] {
    return [join(this.#folder, `${id}.bundle`), join(this.#folder, `${id}.json`)];
  }

  /** Somebody still gets pieces of it. */
  used(path: string): void {
    if (!path.startsWith(plainPath(this.#folder))) return;
    const about = path.replace(/\.bundle$/, ".json");
    // Not of the file itself, which would then be another version.
    if (existsSync(about)) utimesSync(about, new Date(), new Date());
  }

  #tidy(): void {
    if (!existsSync(this.#folder)) return;
    const old = (file: string) => Date.now() - statSync(file).mtimeMs > KEPT_MS;
    for (const id of new Set(readdirSync(this.#folder).map((name) => name.split(".")[0]!))) {
      const files = this.#filesOf(id).filter((file) => existsSync(file));
      if (!this.#packing.has(id) && files.every(old)) for (const file of files) rmSync(file, { force: true });
    }
  }

  close(): void {
    clearInterval(this.#tidying);
  }
}
