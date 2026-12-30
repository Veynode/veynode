import { type DiskCopy, type DiskItem, type DiskTree, MOST_PIECE, type Params, type SameName } from "@veynode/protocol";
import {
  chmod,
  constants,
  copyFile,
  type FileHandle,
  lstat,
  mkdir,
  open,
  readdir,
  readlink,
  stat,
  statfs,
  symlink,
  utimes,
} from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";

import {
  COMING,
  copyName,
  freeName,
  keepsItself,
  mayReplace,
  type Move,
  moveAll,
  type Piece,
  readPiece,
  removeComing,
  sameNames,
  settle,
  walkDisk,
} from "../bench/disk";
import { forkOf, giveExtras, kept, unlock } from "../bench/mac-extras";
import { isWithin, refused } from "../bench/on-disk";
import { type Gone, keepGone, trash } from "../bench/trash";
import { isWindows, plainPath } from "../programs";
import type { KeptCopies, KeptCopy } from "../store/kept-copies";
import { Refused } from "./others";

/** Where files come from. */
export type Source = {
  walk: (paths: string[]) => Promise<DiskTree>;
  piece: (piece: Piece) => Promise<Uint8Array>;
  /** So many bytes are asked for at once. */
  most?: number;
  /** For so long it is waited for when it went away. */
  patience?: number;
};
/** What is copied. `from`: another computer, or what else has the files. */
export type Copy = Omit<Params<"disk/copy">, "from"> & { from?: string | Source | undefined };
const HERE: Source = { walk: (paths) => walkDisk(paths, true), piece: readPiece };

type Options = {
  /** Another computer of the account. */
  source: (device: string) => Source;
  /** The folder with what the person sends in a chat. */
  folderOf: (sessionId: string) => string;
  onChange: (copies: DiskCopy[]) => void;
  stayAwake: (id: string, atWork: boolean) => void;
  /** In place of that of each source, in a test. */
  patience?: number;
  /** Has how far those from other computers are, for the node after this one. */
  kept?: KeptCopies;
  /** Where what has moved to another disk is put. Not the person's own Trash in a test. */
  trash?: (paths: string[]) => Promise<unknown>;
};

/** What is asked for and has not come yet, at the most: enough to fill a fast line, and little to have in memory. */
const MOST_ASKED = 64;
const MOST_ASKED_BYTES = 8 * MOST_PIECE;
/** How often it is told how far they are. */
const TOLD_MS = 500;
/** So long each change tells of one that is over, too. */
const NEWS_MS = 60_000;
/** So long it is known: a page that was away meanwhile, as on a locked phone, hears of it when it is back. */
const KEPT_MS = 3600_000;
/** A computer may be off over some days. Each piece says of which version it is, so what has come stays good. */
const PATIENCE_MS = 7 * 86_400_000;
/** So often it is asked again, and once it has been away for `AWAY_MS`, less often. This computer may sleep then, too. */
const AGAIN_MS = 1000;
const SELDOM_MS = 15_000;
const AWAY_MS = 120_000;
/** What a node left behind that ended meanwhile. Another one may still work at something younger. */
const LEFT_MS = 86_400_000;
/** So often one that is still waited for is marked as young. */
const YOUNG_MS = 3600_000;

type Job = {
  copy: DiskCopy;
  stop: AbortController;
  over: Promise<void>;
  isOld?: true;
  /** It goes on after a restart. */
  kept?: KeptCopy | undefined;
  /** Until this computer may sleep, as nothing comes. */
  away?: Timer | undefined;
};

/** Gets files to this computer. The one they come to does the work: the page that asked for it may be gone by then. */
export class Copying {
  readonly #options: Options;
  readonly #jobs = new Map<string, Job>();
  /** Where files are on their way to now. */
  readonly #coming = new Set<string>();
  #telling: Timer | undefined;
  #isClosed = false;

  constructor(options: Options) {
    this.#options = options;
  }

  /** Whether a restart would end or hold up something. One that waits for a computer goes on after it. */
  get isAtWork(): boolean {
    return [...this.#jobs.values()].some(({ copy, kept }) => copy.is === "going" || (copy.is === "waiting" && !kept));
  }

  /** Also of those that no change tells of any more. */
  get all(): DiskCopy[] {
    return [...this.#jobs.values()].map(({ copy }) => copy);
  }

  /** Begins, or says which names are there already and need an answer first. */
  async begin({ id, from, paths, to, same }: Copy): Promise<{ same: string[] }> {
    // Asked for once more, as the connection went before the answer.
    if (this.#jobs.has(id)) return { same: [] };
    const names = paths.map(nameIn);
    if (same === "replace") mayReplace();
    let folder: string;
    if ("folder" in to) {
      folder = to.folder;
      if (!(await stat(folder).catch(() => undefined))?.isDirectory()) throw new Error("This folder is gone");
      if (from === undefined && isWithin(folder, paths)) throw new Error("A folder cannot go into itself");
      if (from === undefined && same === "replace") for (const path of paths) await keepsItself(path, folder);
      const there = same === undefined ? await sameNames(folder, names) : [];
      if (there.length > 0) return { same: there };
    } else {
      // One may have the name of another that was sent before.
      folder = join(this.#options.folderOf(to.chat), crypto.randomUUID().slice(0, 8));
      await mkdir(folder, { mode: 0o700 });
    }
    if (this.#jobs.has(id)) return { same: [] };
    const far = typeof from === "string" ? this.#options.source(from) : from;
    this.#start({ id, to: folder, names }, (job) =>
      this.#copy(job, far === undefined ? HERE : this.#patient(far, job), paths, folder, same, from),
    );
    return { same: [] };
  }

  /** Goes on with what the node before this one had not finished. `ready`: it is known which computers there are. */
  goOn(ready: Promise<void>): void {
    for (const kept of this.#options.kept?.left() ?? []) {
      const { id, from, paths, names, to, same, coming } = kept.about;
      this.#coming.add(coming);
      this.#start(
        { id, to, names },
        async (job) => {
          await untilAborted(
            ready.catch(() => {}),
            job.stop.signal,
          );
          await this.#copy(job, this.#patient(this.#options.source(from), job), paths, to, same);
        },
        kept,
      );
    }
  }

  has(id: string): boolean {
    return this.#jobs.has(id);
  }

  /** What `moveOnDisk` cannot do at once, as some of it is on another disk. */
  move(id: string, what: Move): void {
    const names = what.from.map(nameIn);
    this.#start({ id, to: what.folder, names, moves: true }, (job) => this.#move(job, what));
  }

  #start(
    about: Pick<DiskCopy, "id" | "to" | "names" | "moves">,
    work: (job: Job) => Promise<void>,
    kept?: KeptCopy,
  ): void {
    const { id } = about;
    const copy: DiskCopy = { ...about, to: plainPath(about.to), bytes: 0, done: 0, is: "going", made: [] };
    const { promise: over, resolve: end } = Promise.withResolvers<void>();
    const job: Job = { copy, stop: new AbortController(), over, kept };
    this.#jobs.set(id, job);
    this.#options.stayAwake(id, true);
    this.#tell();
    void work(job)
      .then(
        () => {
          copy.is = "done";
          job.kept?.remove();
        },
        async (error: unknown) => {
          // To the pages it is still on its way.
          if (this.#isLeft(job)) return;
          if (job.kept) {
            // It may not even have gone on yet.
            const { coming } = job.kept.about;
            await removeComing(coming).catch(() => {});
            this.#coming.delete(coming);
            job.kept.remove();
          }
          copy.is = job.stop.signal.aborted ? "stopped" : "failed";
          if (copy.is === "failed") copy.why = error instanceof Error ? error.message : String(error);
        },
      )
      .finally(() => {
        clearTimeout(job.away);
        this.#options.stayAwake(id, false);
        end();
        if (this.#isLeft(job)) return;
        this.#tell();
        setTimeout(() => {
          job.isOld = true;
          this.#tell();
        }, NEWS_MS).unref();
        setTimeout(() => this.#jobs.delete(id), KEPT_MS).unref();
      });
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
    this.#isClosed = true;
    for (const { copy, stop, kept } of this.#jobs.values()) {
      if (copy.is === "going" || copy.is === "waiting") kept?.leave();
      stop.abort(new Error("Stopped"));
    }
    clearTimeout(this.#telling);
  }

  /** The next node goes on with it. */
  #isLeft = ({ copy, kept }: Job): boolean => this.#isClosed && kept !== undefined && copy.is !== "done";

  async #copy(
    job: Job,
    source: Source,
    paths: string[],
    folder: string,
    same?: SameName,
    from?: Copy["from"],
  ): Promise<void> {
    const { copy } = job;
    const { signal } = job.stop;
    await this.#sweep(folder);
    // One that goes on has some of its own there.
    const skipped = new Set(same === "skip" && !job.kept ? await sameNames(folder, copy.names) : []);
    const wanted = paths.filter((path) => !skipped.has(nameIn(path)));
    if (wanted.length === 0) return;
    if (new Set(wanted.map(nameIn)).size < wanted.length) throw new Error("Two of these have the same name");
    signal.throwIfAborted();
    if (typeof from === "string") {
      const about = {
        id: copy.id,
        from,
        paths: wanted,
        names: copy.names,
        to: folder,
        same,
        coming: newComing(folder),
      };
      job.kept = this.#options.kept?.begin(about);
    }
    const { kept } = job;
    if (kept) copy.made.push(...kept.made.values());
    const tree = await this.#look(job, source, wanted);
    // Of one that goes on some has its room already.
    if (!kept?.isLeft && !(await mayClone(source, wanted, folder))) await fits(copy.bytes, folder);
    await this.#fetch(job, source, tree, folder, async (coming) => {
      const replaced: Gone[] = [];
      for (const [name, path] of tree.tops) {
        signal.throwIfAborted();
        const isBeside = source === HERE && same === "both" && resolve(dirname(path)) === resolve(folder);
        const at = await settle(join(coming, name), folder, same, replaced, isBeside ? copyName : freeName);
        if (at !== undefined) {
          kept?.settled(name, at);
          copy.made.push(at);
        }
        if (replaced.length > 0) copy.replaced = keepGone(copy.id, replaced);
      }
    });
  }

  async #move(job: Job, what: Move) {
    const { from, folder, same, far, replaced } = what;
    const { signal } = job.stop;
    await this.#sweep(folder);
    const skipped = new Set(same === "skip" ? await sameNames(folder, from.map(nameIn)) : []);
    const trees = new Map<string, Tree>();
    // All of them before the first: only then it is known how much it is.
    for (const path of far) if (!skipped.has(nameIn(path))) trees.set(path, await this.#look(job, HERE, [path]));
    await fits(job.copy.bytes, folder);
    const keep = () => {
      if (replaced.length > 0) job.copy.replaced = keepGone(job.copy.id, replaced);
    };
    await moveAll(
      what,
      job.copy.made,
      async (path, how) => {
        const tree = trees.get(path);
        if (!tree) return undefined;
        let at: string | undefined;
        await this.#fetch(job, HERE, tree, folder, async (coming) => {
          signal.throwIfAborted();
          at = await settle(join(coming, nameIn(path)), folder, how, replaced);
        });
        if (at !== undefined)
          await (this.#options.trash ?? trash)([path]).catch((cause: unknown) => {
            const why = "It was copied, but is still where it was: that disk has no Trash";
            throw new Error(`${why}. ${nameIn(path)}`, { cause });
          });
        return at;
      },
      signal,
    ).finally(keep);
  }

  async #look(job: Job, source: Source, paths: string[]): Promise<Tree> {
    const { copy, stop } = job;
    const { signal } = stop;
    const tops = new Map(paths.map((path) => [nameIn(path), path]));
    let all = job.kept?.items;
    // Known before all of it is looked at, for what is shown of it meanwhile.
    if (source === HERE && paths.length === 1 && (await isFolder(paths[0]!))) copy.folder = true;
    if (!all) {
      // Only of those here it can be told how far that is.
      const { items } = await (source === HERE
        ? walkDisk(paths, true, (found) => {
            signal.throwIfAborted();
            copy.found = found;
            this.#tellSoon();
          })
        : source.walk(paths));
      signal.throwIfAborted();
      checkPaths(items, tops);
      all = kept(items);
      job.kept?.found(all);
    }
    const made = job.kept?.made;
    for (const name of made?.keys() ?? []) tops.delete(name);
    const tree = { tops, items: made?.size ? all.filter(({ path }) => tops.has(path.split("/")[0]!)) : all };
    delete copy.found;
    if (copy.names.length === 1 && all.some(({ is, path }) => is === "folder" && path === copy.names[0]))
      copy.folder = true;
    copy.bytes += tree.items.reduce((sum, { bytes, fork = 0 }) => sum + bytes + fork, 0);
    this.#tell();
    return tree;
  }

  /** Gets them into a folder that nobody sees. `place` takes them out of it once all are there. */
  async #fetch(job: Job, source: Source, tree: Tree, folder: string, place: (coming: string) => Promise<void>) {
    const coming = job.kept?.about.coming ?? newComing(folder);
    this.#coming.add(coming);
    // Another node here may look after what is left behind, and does not know of this one.
    const stayYoung = () => void utimes(coming, new Date(), new Date()).catch(() => {});
    const young = setInterval(stayYoung, YOUNG_MS).unref();
    let isLeft = false;
    try {
      await mkdir(coming, { mode: 0o700 }).catch(async (error: unknown) => {
        if (!job.kept?.isLeft || !(await isFolder(coming))) throw refused(error, basename(folder));
        stayYoung();
      });
      await this.#get(tree, coming, source, job);
      await place(coming);
    } catch (error) {
      isLeft = this.#isLeft(job);
      throw error;
    } finally {
      clearInterval(young);
      // What happened before is what the person has to hear.
      if (!isLeft) await removeComing(coming).catch(() => {});
      this.#coming.delete(coming);
    }
  }

  async #sweep(folder: string): Promise<void> {
    for (const name of await readdir(folder).catch(() => [])) {
      const at = join(folder, name);
      if (!name.startsWith(COMING) || this.#coming.has(at)) continue;
      const about = await lstat(at).catch(() => undefined);
      if (about?.isDirectory() && Date.now() - about.mtimeMs > LEFT_MS) await removeComing(at).catch(() => {});
    }
  }

  async #get({ items, tops }: Tree, coming: string, source: Source, job: Job): Promise<void> {
    const { copy, kept, stop } = job;
    const { signal } = stop;
    const isLeft = kept?.isLeft === true;
    const at = ({ path }: DiskItem) => join(coming, ...path.split("/"));
    for (const item of items)
      if (item.is === "folder")
        await mkdir(at(item)).catch(async (error: unknown) => {
          if (!isLeft || !(await isFolder(at(item)))) failing(item)(error);
        });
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
    const isHere = source === HERE;
    let canClone = isHere && process.platform === "darwin";
    for (const item of items) {
      if (over.aborted) break;
      if (item.is === "link")
        await symlink(item.link, at(item)).catch(async (error: unknown) => {
          const there = isLeft ? await readlink(at(item)).catch(() => undefined) : undefined;
          if (there !== item.link) failing(item)(error);
        });
      if (item.is !== "file") continue;
      const [top, ...rest] = item.path.split("/");
      const from = [tops.get(top!)!, ...rest].join("/");
      const { bytes: size, fork = 0, version } = item;
      if (canClone) {
        // Both share their place on the disk until one is changed. What a Mac keeps beside it comes along.
        canClone = await copyFile(from, at(item), constants.COPYFILE_FICLONE_FORCE).then(
          () => true,
          () => false,
        );
        if (canClone) {
          unlock(at(item));
          copy.done += size + fork;
          this.#tellSoon();
          continue;
        }
        await fits(copy.bytes - copy.done, coming);
      }
      let file: Promise<FileHandle> | undefined;
      let forked: Promise<FileHandle> | undefined;
      const intoFile = () => (file ??= openNew(at(item), isLeft).then((one) => (opened.add(one), one)));
      const intoFork = async () => {
        await intoFile();
        return await (forked ??= open(forkOf(at(item)), constants.O_RDWR | constants.O_CREAT).then(
          (one) => (opened.add(one), one),
        ));
      };
      const parts = [...partsOf(size), ...partsOf(fork).map((part) => ({ ...part, isFork: true }))];
      if (size === 0) parts.unshift({ from: 0, bytes: 0 });
      let left = parts.length;
      for (const part of parts) {
        if (over.aborted) break;
        const { bytes } = part;
        await room.take(bytes);
        work(async () => {
          try {
            over.throwIfAborted();
            const into = await ("isFork" in part ? intoFork() : intoFile());
            if (bytes > 0) {
              const before = kept?.has(item, part) ? await readSome(into, part) : undefined;
              if (!before || !kept?.isSame(item, part, before)) {
                const piece = await source.piece({ path: from, version, ...part });
                if (piece.length !== bytes) throw new Error(`Not all of this came. ${basename(item.path)}`);
                over.throwIfAborted();
                await writeAll(into, piece, part.from);
                kept?.came(item, part, piece);
              }
              copy.done += bytes;
              this.#tellSoon();
            }
          } catch (error) {
            throw refused(error, basename(item.path));
          } finally {
            room.give(bytes);
            left--;
            if (left === 0 && !over.aborted) {
              for (const one of [await file, await forked])
                if (one) {
                  opened.delete(one);
                  await one.close();
                }
              giveExtras(at(item), item, isHere);
              await finish(at(item), item);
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
        giveExtras(at(item), item, isHere);
        if (!isWindows) await chmod(at(item), item.mode | 0o700);
        await utimes(at(item), item.changed / 1000, item.changed / 1000);
      }
  }

  /** A line that breaks is made again: what has come is not asked for a second time. */
  #patient({ walk, piece, most, patience: own = PATIENCE_MS }: Source, job: Job): Source {
    const { signal } = job.stop;
    const patience = this.#options.patience ?? own;
    const insist = async <T>(ask: () => Promise<T>): Promise<T> => {
      for (let since: number | undefined; ;) {
        signal.throwIfAborted();
        try {
          const answer = await untilAborted(ask(), signal);
          if (since !== undefined) this.#comes(job);
          return answer;
        } catch (error) {
          signal.throwIfAborted();
          // It heard, and said no.
          if (error instanceof Refused) throw error;
          since ??= Date.now();
          const gone = Date.now() - since;
          if (gone > patience) throw error;
          this.#waits(job);
          await untilAborted(Bun.sleep(Math.min(gone < AWAY_MS ? AGAIN_MS : SELDOM_MS, patience)), signal);
        }
      }
    };
    return {
      walk: (paths) => insist(() => walk(paths)),
      piece: (which) => insist(() => piece(which)),
      ...(most && { most }),
    };
  }

  #waits(job: Job): void {
    const { copy } = job;
    if (copy.is === "waiting") return;
    copy.is = "waiting";
    job.away ??= setTimeout(() => this.#options.stayAwake(copy.id, false), AWAY_MS).unref();
    this.#tellSoon();
  }

  #comes(job: Job): void {
    clearTimeout(job.away);
    job.away = undefined;
    job.copy.is = "going";
    this.#options.stayAwake(job.copy.id, true);
    this.#tellSoon();
  }

  #tellSoon(): void {
    this.#telling ??= setTimeout(() => this.#tell(), TOLD_MS);
  }

  #tell(): void {
    clearTimeout(this.#telling);
    this.#telling = undefined;
    this.#options.onChange([...this.#jobs.values()].flatMap(({ copy, isOld }) => (isOld ? [] : [copy])));
  }
}

/** What is in these, by their names in the folder they come to. */
type Tree = { tops: ReadonlyMap<string, string>; items: DiskItem[] };

const partsOf = (bytes: number): { from: number; bytes: number }[] =>
  Array.from({ length: Math.ceil(bytes / MOST_PIECE) }, (_, i) => {
    const from = i * MOST_PIECE;
    return { from, bytes: Math.min(MOST_PIECE, bytes - from) };
  });

const newComing = (folder: string) => join(folder, COMING + crypto.randomUUID().slice(0, 8));

const isFolder = async (path: string) => (await lstat(path).catch(() => undefined))?.isDirectory() === true;

/** `isLeft`: some of it may be there from before. Nothing is written through a link, which it never was. */
async function openNew(path: string, isLeft: boolean): Promise<FileHandle> {
  if (isLeft && (await lstat(path).catch(() => undefined))?.isFile()) {
    // One that was whole may not be written in any more.
    await chmod(path, 0o600);
    return await open(path, "r+");
  }
  return await open(path, "wx+");
}

/** Shorter than that where the file ends before. */
async function readSome(file: FileHandle, { from, bytes }: { from: number; bytes: number }): Promise<Uint8Array> {
  const into = new Uint8Array(bytes);
  let length = 0;
  while (length < bytes) {
    const { bytesRead } = await file.read(into, length, bytes - length, from + length);
    if (bytesRead === 0) break;
    length += bytesRead;
  }
  return into.subarray(0, length);
}

async function fits(bytes: number, folder: string): Promise<void> {
  const { bavail, bsize } = await statfs(folder);
  if (bytes > bavail * bsize) throw new Error("There is not enough room for this on the disk");
}

/** Whether they may need no room of their own: most disks of a Mac can have the same bytes for both. */
async function mayClone(source: Source, paths: string[], folder: string): Promise<boolean> {
  if (source !== HERE || process.platform !== "darwin") return false;
  const [there, ...own] = await Promise.all([stat(folder), ...paths.map((path) => lstat(path))]);
  return own.every(({ dev }) => dev === there.dev);
}

/** Of a path of any system. Only on Windows a backslash is not a part of the name. */
function nameIn(path: string): string {
  const cuts = /^([a-z]:|\\\\)/i.test(path) ? /[/\\]+/ : /\/+/;
  return path.split(cuts).findLast((part) => part !== "") ?? "";
}

/** Nothing gets out of the folder that it is for, whatever the other computer says. */
function checkPaths(items: DiskItem[], tops: ReadonlyMap<string, string>): void {
  const folders = new Set(items.flatMap(({ is, path }) => (is === "folder" ? [path] : [])));
  const isBad = (part: string) =>
    part === "" ||
    part === "." ||
    part === ".." ||
    part.includes("\0") ||
    (isWindows && /[\\:*?"<>|]|[. ]$/.test(part));
  for (const { path } of items) {
    const parts = path.split("/");
    // In a link it would be written to wherever that leads.
    const isLoose = parts.length > 1 && !folders.has(parts.slice(0, -1).join("/"));
    if (!tops.has(parts[0]!) || isLoose || parts.some(isBad)) throw new Error(`This name cannot be used here. ${path}`);
  }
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

async function finish(path: string, { mode, changed }: DiskItem): Promise<void> {
  if (!isWindows) await chmod(path, mode);
  await utimes(path, changed / 1000, changed / 1000);
}

function untilAborted<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
  const { promise, reject } = Promise.withResolvers<never>();
  const stop = () => reject(signal.reason);
  signal.addEventListener("abort", stop, { once: true });
  return Promise.race([work, promise]).finally(() => signal.removeEventListener("abort", stop));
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
