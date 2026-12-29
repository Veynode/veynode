import { type DiskCopy, type DiskItem, type DiskTree, MOST_PIECE, type Params, type SameName } from "@veynode/protocol";
import { chmod, type FileHandle, lstat, mkdir, open, readdir, stat, statfs, symlink, utimes } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";

import {
  COMING,
  copyName,
  freeName,
  isWithin,
  readPiece,
  refused,
  removeComing,
  sameNames,
  settle,
  walkDisk,
} from "../bench/disk";
import { isWindows, plainPath } from "../programs";
import { Refused } from "./others";

type Piece = { path: string; version: string; from: number; bytes: number };
/** Where files come from. */
export type Source = {
  walk: (paths: string[]) => Promise<DiskTree>;
  piece: (piece: Piece) => Promise<Uint8Array>;
  /** So many bytes are asked for at once. */
  most?: number;
};
/** What is copied. `from`: another computer, or what else has the files. */
export type Copy = Omit<Params<"disk/copy">, "from"> & { from?: string | Source | undefined };
const HERE: Source = {
  walk: walkDisk,
  piece: ({ path, version, from, bytes }) => readPiece(path, version, from, bytes),
};

type Options = {
  /** Another computer of the account. */
  source: (device: string) => Source;
  /** The folder with what the person sends in a chat. */
  folderOf: (sessionId: string) => string;
  onChange: (copies: DiskCopy[]) => void;
  stayAwake: (id: string, atWork: boolean) => void;
  /** For so long a computer that went away is waited for. */
  patience?: number;
};

/** What is asked for and has not come yet, at the most: enough to fill a fast line, and little to have in memory. */
const MOST_ASKED = 64;
const MOST_ASKED_BYTES = 8 * MOST_PIECE;
/** How often it is told how far they are. */
const TOLD_MS = 500;
/** So long it is known that one is over. */
const KEPT_MS = 60_000;
const PATIENCE_MS = 120_000;
const AGAIN_MS = 1000;
/** What a node left behind that ended meanwhile. Another one may still work at something younger. */
const LEFT_MS = 86_400_000;

type Job = { copy: DiskCopy; stop: AbortController; over: Promise<void> };

/** Gets files to this computer. The one they come to does the work: the page that asked for it may be gone by then. */
export class Copying {
  readonly #options: Options;
  readonly #jobs = new Map<string, Job>();
  #telling: Timer | undefined;

  constructor(options: Options) {
    this.#options = options;
  }

  get all(): DiskCopy[] {
    return [...this.#jobs.values()].map(({ copy }) => copy);
  }

  /** Begins, or says which names are there already and need an answer first. */
  async begin({ id, from, paths, to, same }: Copy): Promise<{ same: string[] }> {
    // Asked for once more, as the connection went before the answer.
    if (this.#jobs.has(id)) return { same: [] };
    const names = paths.map(nameIn);
    let folder: string;
    if ("folder" in to) {
      folder = to.folder;
      if (!(await stat(folder).catch(() => undefined))?.isDirectory()) throw new Error("This folder is gone");
      if (from === undefined && isWithin(folder, paths)) throw new Error("A folder cannot go into itself");
      const there = same === undefined ? await sameNames(folder, names) : [];
      if (there.length > 0) return { same: there };
    } else {
      // One may have the name of another that was sent before.
      folder = join(this.#options.folderOf(to.chat), crypto.randomUUID().slice(0, 8));
      await mkdir(folder, { mode: 0o700 });
    }
    if (this.#jobs.has(id)) return { same: [] };
    const copy: DiskCopy = { id, to: plainPath(folder), names, bytes: 0, done: 0, is: "going", made: [] };
    const { promise: over, resolve: end } = Promise.withResolvers<void>();
    const job: Job = { copy, stop: new AbortController(), over };
    this.#jobs.set(id, job);
    this.#options.stayAwake(id, true);
    this.#tell();
    const far = typeof from === "string" ? this.#options.source(from) : from;
    const source = far === undefined ? HERE : this.#patient(far, job);
    void this.#run(job, source, paths, folder, same)
      .then(
        () => (copy.is = "done"),
        (error: unknown) => {
          copy.is = job.stop.signal.aborted ? "stopped" : "failed";
          if (copy.is === "failed") copy.why = error instanceof Error ? error.message : String(error);
        },
      )
      .finally(() => {
        this.#options.stayAwake(id, false);
        end();
        this.#tell();
        setTimeout(() => {
          this.#jobs.delete(id);
          this.#tell();
        }, KEPT_MS).unref();
      });
    return { same: [] };
  }

  /** Once it has ended: whether all of it is there. */
  async isThere(id: string): Promise<boolean> {
    const job = this.#jobs.get(id);
    await job?.over;
    return job?.copy.is === "done";
  }

  stop(id: string): void {
    this.#jobs.get(id)?.stop.abort(new Error("Stopped"));
  }

  close(): void {
    for (const { stop } of this.#jobs.values()) stop.abort(new Error("Stopped"));
    clearTimeout(this.#telling);
  }

  async #run({ copy, stop: { signal } }: Job, source: Source, paths: string[], folder: string, same?: SameName) {
    await sweep(folder);
    const skipped = new Set(same === "skip" ? await sameNames(folder, copy.names) : []);
    const wanted = paths.filter((path) => !skipped.has(nameIn(path)));
    if (wanted.length === 0) return;
    if (new Set(wanted.map(nameIn)).size < wanted.length) throw new Error("Two of these have the same name");
    const { items } = await source.walk(wanted);
    signal.throwIfAborted();
    const tops = new Map(wanted.map((path) => [nameIn(path), path]));
    for (const { path } of items) checkPath(path, tops);
    copy.bytes = items.reduce((sum, { bytes }) => sum + bytes, 0);
    this.#tell();
    const { bavail, bsize } = await statfs(folder);
    if (copy.bytes > bavail * bsize) throw new Error("There is not enough room for this on the disk");
    const coming = join(folder, COMING + crypto.randomUUID().slice(0, 8));
    await mkdir(coming, { mode: 0o700 });
    try {
      await this.#fetch(items, tops, coming, source, copy, signal);
      if (same === "replace" && (await sameNames(folder, [...tops.keys()])).length > 0) copy.replaced = true;
      for (const [name, path] of tops) {
        signal.throwIfAborted();
        const isBeside = source === HERE && same === "both" && resolve(dirname(path)) === resolve(folder);
        const at = await settle(join(coming, name), folder, same, isBeside ? copyName : freeName);
        if (at !== undefined) copy.made.push(at);
      }
    } finally {
      await removeComing(coming);
    }
  }

  async #fetch(
    items: DiskItem[],
    tops: ReadonlyMap<string, string>,
    coming: string,
    source: Source,
    copy: DiskCopy,
    signal: AbortSignal,
  ): Promise<void> {
    const at = ({ path }: DiskItem) => join(coming, ...path.split("/"));
    for (const item of items) if (item.is === "folder") await mkdir(at(item)).catch(failing(item));
    const failed = new AbortController();
    const over = AbortSignal.any([signal, failed.signal]);
    const room = new Room(MOST_ASKED, source.most ?? MOST_ASKED_BYTES);
    const opened = new Set<FileHandle>();
    const all: Promise<void>[] = [];
    const work = (job: () => Promise<void>) =>
      void all.push(
        job().catch((error: unknown) => {
          failed.abort(error);
        }),
      );
    for (const item of items) {
      if (over.aborted) break;
      if (item.is === "link") await symlink(item.link, at(item)).catch(failing(item));
      if (item.is !== "file") continue;
      const [top, ...rest] = item.path.split("/");
      const from = [tops.get(top!)!, ...rest].join("/");
      let file: Promise<FileHandle> | undefined;
      const parts = Math.max(1, Math.ceil(item.bytes / MOST_PIECE));
      let left = parts;
      for (let i = 0; i < parts && !over.aborted; i++) {
        const start = i * MOST_PIECE;
        const bytes = Math.min(MOST_PIECE, item.bytes - start);
        await room.take(bytes);
        work(async () => {
          try {
            over.throwIfAborted();
            file ??= open(at(item), "wx").then((one) => (opened.add(one), one));
            const into = await file;
            if (bytes > 0) {
              const piece = await source.piece({ path: from, version: item.version, from: start, bytes });
              if (piece.length !== bytes) throw new Error(`Not all of this came. ${basename(item.path)}`);
              over.throwIfAborted();
              await writeAll(into, piece, start);
              copy.done += bytes;
              this.#tellSoon();
            }
          } catch (error) {
            throw refused(error, basename(item.path));
          } finally {
            room.give(bytes);
            left--;
            const whole = left === 0 && !over.aborted ? await file : undefined;
            if (whole) {
              opened.delete(whole);
              await finish(whole, at(item), item);
            }
          }
        });
      }
    }
    await Promise.all(all);
    // Those of which not all came.
    for (const file of opened) await file.close();
    signal.throwIfAborted();
    if (failed.signal.aborted) throw failed.signal.reason;
    // Whatever was put into it has changed when, and one that may not be written in could not have got anything.
    for (const item of items.toReversed())
      if (item.is === "folder") {
        if (!isWindows) await chmod(at(item), item.mode | 0o700);
        await utimes(at(item), item.changed / 1000, item.changed / 1000);
      }
  }

  /** A line that breaks is made again: what has come is not asked for a second time. */
  #patient({ walk, piece, most }: Source, { copy, stop: { signal } }: Job): Source {
    const patience = this.#options.patience ?? PATIENCE_MS;
    const insist = async <T>(ask: () => Promise<T>): Promise<T> => {
      for (let since: number | undefined; ;) {
        signal.throwIfAborted();
        try {
          const answer = await untilAborted(ask(), signal);
          if (since !== undefined) copy.is = "going";
          return answer;
        } catch (error) {
          signal.throwIfAborted();
          // It heard, and said no.
          if (error instanceof Refused) throw error;
          since ??= Date.now();
          if (Date.now() - since > patience) throw error;
          copy.is = "waiting";
          this.#tellSoon();
          await untilAborted(Bun.sleep(Math.min(AGAIN_MS, patience)), signal);
        }
      }
    };
    return {
      walk: (paths) => insist(() => walk(paths)),
      piece: (which) => insist(() => piece(which)),
      ...(most && { most }),
    };
  }

  #tellSoon(): void {
    this.#telling ??= setTimeout(() => this.#tell(), TOLD_MS);
  }

  #tell(): void {
    clearTimeout(this.#telling);
    this.#telling = undefined;
    this.#options.onChange(this.all);
  }
}

/** Of a path of any system. */
const nameIn = (path: string): string =>
  path
    .replace(/[/\\]+$/, "")
    .split(/[/\\]/)
    .at(-1) ?? "";

/** Nothing gets out of the folder that it is for, whatever the other computer says. */
function checkPath(path: string, tops: ReadonlyMap<string, string>): void {
  const parts = path.split("/");
  const isBad = (part: string) =>
    part === "" ||
    part === "." ||
    part === ".." ||
    part.includes("\0") ||
    (isWindows && /[\\:*?"<>|]|[. ]$/.test(part));
  if (!tops.has(parts[0]!) || parts.some(isBad)) throw new Error(`This name cannot be used here. ${path}`);
}

const failing = (item: DiskItem) => (error: unknown) => {
  throw refused(error, basename(item.path));
};

async function writeAll(file: FileHandle, bytes: Uint8Array, from: number): Promise<void> {
  for (let at = 0; at < bytes.length;) {
    const { bytesWritten } = await file.write(bytes, at, bytes.length - at, from + at);
    at += bytesWritten;
  }
}

async function finish(file: FileHandle, path: string, { mode, changed }: DiskItem): Promise<void> {
  await file.close();
  if (!isWindows) await chmod(path, mode);
  await utimes(path, changed / 1000, changed / 1000);
}

function untilAborted<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
  const { promise, reject } = Promise.withResolvers<never>();
  const stop = () => reject(signal.reason);
  signal.addEventListener("abort", stop, { once: true });
  return Promise.race([work, promise]).finally(() => signal.removeEventListener("abort", stop));
}

async function sweep(folder: string): Promise<void> {
  for (const name of await readdir(folder).catch(() => [])) {
    if (!name.startsWith(COMING)) continue;
    const at = join(folder, name);
    const about = await lstat(at).catch(() => undefined);
    if (about?.isDirectory() && Date.now() - about.mtimeMs > LEFT_MS) await removeComing(at);
  }
}

/** For so many at once, which are so large together. One that is larger than all gets in alone. */
class Room {
  #count = 0;
  #bytes = 0;
  readonly #waiting: (() => void)[] = [];
  constructor(
    private readonly most: number,
    private readonly mostBytes: number,
  ) {}

  async take(bytes: number): Promise<void> {
    while (this.#count > 0 && (this.#count >= this.most || this.#bytes + bytes > this.mostBytes))
      await new Promise<void>((resolve) => this.#waiting.push(resolve));
    this.#count++;
    this.#bytes += bytes;
  }

  give(bytes: number): void {
    this.#count--;
    this.#bytes -= bytes;
    for (const goOn of this.#waiting.splice(0)) goOn();
  }
}
