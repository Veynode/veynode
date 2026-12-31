import {
  MOST_PIECE,
  type Method,
  type PackedProject,
  type Params,
  type ProjectPlace,
  type Results,
  type Setup,
  type SetupFailure,
  type SetupStep,
} from "@veynode/protocol";
import { existsSync, mkdirSync, readdirSync, rmdirSync, rmSync, statSync } from "node:fs";
import { mkdir, open, statfs } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, dirname, isAbsolute, join, normalize, resolve } from "node:path";

import { COMING, type Piece } from "../bench/disk";
import { GUARDED } from "../bench/files";
import { runOnce } from "../bench/run-once";
import { answerOf, find, isWindows, plainPath } from "../programs";
import { readJson, replaceFile } from "../store/json-file";
import { installOf, keepLock, putEnv } from "./moving-env";
import { Refused } from "./others";
import { comingBeside, isEmptyFolder, isKnownNow, isLaidOut, layOut } from "./setup-git";

type Bring = Omit<Params<"project/set_up">, "to">;

/** What is kept of one, so that it goes on after a restart. */
type Job = Bring & {
  setup: Setup;
  /** A chat of this computer waits for it, and not one of another. */
  isForChat: boolean;
  packed?: PackedProject | undefined;
  /** What the command that failed printed last. */
  output?: string | undefined;
  /** The process that installs: it goes on when this node is ended the hard way. */
  installing?: { pid: number; since: string } | undefined;
};

/** What this computer has, and what macOS can give it. Others in a test. */
export type Machine = {
  home: string;
  /** Bytes that are free on the disk of this folder. */
  free: (folder: string) => Promise<number>;
  hasGit: () => Promise<boolean>;
  /** Asks the person on the screen. Undefined where nothing does. */
  installGit?: (() => Promise<void>) | undefined;
  /** How long it waits until it looks again for a computer or for Git. */
  againMs: number;
};

type Options = {
  /** The data folder of this node. */
  home: string;
  machine?: Partial<Machine> | undefined;
  nameOf: (computer: string) => string;
  isOnline: (computer: string) => boolean;
  ask: <M extends Method>(computer: string, method: M, params: Params<M>) => Promise<Results[M]>;
  piece: (computer: string, piece: Piece) => Promise<Uint8Array>;
  stayAwake: (id: string, atWork: boolean) => void;
  /** Each time that something changes in one. */
  onChange: (setup: Setup) => void;
};

/** So many pieces are asked for at the same time. */
const AT_ONCE = 8;
/** How often it is told how far it is. */
const TOLD_MS = 500;
const INSTALL_MS = 60 * 60_000;
/** So much more than it needs has to be free. */
const SPARE = 50_000_000;
/** One that is over is known for so long: who asked for it may not have heard. */
const KEPT_MS = 24 * 60 * 60_000;
const MOST_OUTPUT = 4000;
const LONGEST_SAID = 200;

/** The computer that has it went away. */
class Away extends Error {}
class Failed extends Error {
  constructor(readonly why: SetupFailure) {
    super(why.kind);
  }
}

/** Apple's own program of that name only asks whether it is to be installed. */
async function hasGit(): Promise<boolean> {
  const git = find("git");
  if (git === undefined) return false;
  if (process.platform !== "darwin" || git !== "/usr/bin/git") return true;
  const said = await answerOf(["/usr/bin/xcode-select", "-p"], process.env);
  return said?.code === 0 && existsSync(join(said.out.trim(), "usr/bin/git"));
}

/** When a process began: with that nobody takes another one for it that has its number later. */
async function begun(pid: number): Promise<string | undefined> {
  if (isWindows) return undefined;
  const said = await answerOf(["ps", "-o", "lstart=", "-p", String(pid)], { ...process.env, LC_ALL: "C" });
  return (said?.code === 0 && said.out.trim()) || undefined;
}

/** Ends with all it started what a node before this one left running. */
async function endLeft({ pid, since }: NonNullable<Job["installing"]>): Promise<void> {
  if ((await begun(pid)) !== since) return;
  try {
    process.kill(-pid, "SIGKILL");
  } catch {
    // It has just ended.
  }
}

const HERE: Machine = {
  home: homedir(),
  free: async (folder) => {
    const { bavail, bsize } = await statfs(folder);
    return bavail * bsize;
  },
  hasGit,
  ...(process.platform === "darwin" && {
    installGit: async () => void (await answerOf(["/usr/bin/xcode-select", "--install"], process.env)),
  }),
  againMs: 3000,
};

/** The first folder above that is there. */
function thereAbove(folder: string): string {
  let at = folder;
  while (!existsSync(at) && dirname(at) !== at) at = dirname(at);
  return at;
}

/**
 * Brings projects to this computer from another one of the person's. It does all of the work here, so it goes on when the
 * page that asked for it is gone, when the other computer is back, and when this node starts again.
 */
export class SettingUp {
  readonly #options: Options;
  readonly #machine: Machine;
  readonly #folder: string;
  readonly #jobs = new Map<string, Job>();
  readonly #beginning = new Map<string, Promise<Setup>>();
  readonly #running = new Map<string, AbortController>();
  readonly #telling = new Map<string, Timer>();
  #again: Timer | undefined;
  #isClosed = false;

  constructor(options: Options) {
    this.#options = options;
    this.#machine = { ...HERE, ...options.machine };
    this.#folder = resolve(options.home, "setups");
    for (const id of existsSync(this.#folder) ? readdirSync(this.#folder) : []) {
      const job = readJson<Job>(this.#fileOf(id));
      const { is, endedAt = 0 } = job?.setup ?? {};
      if (job && !(is === "done" && Date.now() - endedAt > KEPT_MS)) this.#jobs.set(id, job);
      else rmSync(join(this.#folder, id), { recursive: true, force: true });
    }
  }

  /** What was begun before this node started. Not before others can hear of it. */
  start(): void {
    // The chat of another computer that wanted it has not asked for long.
    for (const { id, isForChat, setup } of [...this.#jobs.values()])
      if (!isForChat && Date.now() - setup.startedAt > KEPT_MS) this.drop(id);
    for (const { setup } of this.#jobs.values())
      if (setup.is === "going" || setup.is === "waiting") this.#run(setup.id);
    this.#lookAgain();
  }

  get isAtWork(): boolean {
    return this.#running.size > 0 || this.#beginning.size > 0;
  }

  get(id: string): Setup | undefined {
    return this.#jobs.get(id)?.setup;
  }

  /** Where one would come, and whether there is what it needs. */
  async place(params: Params<"project/place">): Promise<ProjectPlace> {
    let folder: string | undefined;
    for (const one of this.#places(params))
      if (!existsSync(one)) {
        folder = one;
        break;
      }
    const free = await this.#machine.free(thereAbove(folder!));
    return { folder: plainPath(folder!), free, hasGit: await this.#machine.hasGit() };
  }

  /** The same place in the home folder as on the other computer, and never one where something is. */
  *#places({ name, fromHome, under }: Pick<Bring, "name" | "fromHome" | "under">): Generator<string> {
    const { home } = this.#machine;
    const called = basename(name).replace(isWindows ? /[\\:*?"<>|]/g : /\0/g, "-");
    if (called === "" || called === "." || called === "..") throw new Error("This project has no name");
    const way = fromHome === undefined ? undefined : normalize(fromHome);
    // macOS would ask whether Veynode may, on a screen where nobody may sit.
    const isKept = process.platform === "darwin" && way !== undefined && GUARDED.includes(way.split("/")[0]!);
    const isUsable = way !== undefined && !isAbsolute(way) && way !== "." && !/^\.\.(?:[/\\]|$)/.test(way) && !isKept;
    if (under !== undefined && !isAbsolute(under)) throw new Error(`${under} is no folder`);
    const first = under !== undefined ? join(under, called) : join(home, isUsable ? way : called);
    yield first;
    for (let i = 2; ; i++) yield `${first}-${i}`;
  }

  /** One that brings the same: two chats that want it do not get two. */
  same({ from, path, under }: Pick<Bring, "from" | "path" | "under">): Setup | undefined {
    const isSame = (job: Job) => job.from === from && job.path === path && job.under === under;
    const isThere = ({ setup }: Job) => setup.is !== "done" || existsSync(join(setup.folder, ".git"));
    return [...this.#jobs.values()].find((job) => isSame(job) && isThere(job))?.setup;
  }

  /** The chats that wait for something are only these now. */
  keepFor(ids: ReadonlySet<string>): void {
    for (const { id, isForChat, setup } of [...this.#jobs.values()])
      if (isForChat && setup.is !== "done" && !ids.has(id)) this.drop(id);
  }

  /** The same `id` is the same one. */
  async begin(bring: Bring, isForChat = true): Promise<Setup> {
    const known = this.get(bring.id);
    if (known) return known;
    const beginning = this.#beginning.get(bring.id) ?? this.#begin(bring, isForChat);
    this.#beginning.set(bring.id, beginning);
    try {
      return await beginning;
    } finally {
      this.#beginning.delete(bring.id);
    }
  }

  async #begin(bring: Bring, isForChat: boolean): Promise<Setup> {
    const { id, from, name, env, install } = bring;
    let folder: string | undefined;
    // An empty one, so that nobody else takes the place.
    for (const one of this.#places(bring)) {
      await mkdir(dirname(one), { recursive: true });
      const isMade = await mkdir(one).then(
        () => true,
        (error: NodeJS.ErrnoException) => {
          if (error.code === "EEXIST") return false;
          throw new Error(`The folder ${one} cannot be made here`, { cause: error });
        },
      );
      if (!isMade) continue;
      folder = one;
      break;
    }
    const steps: SetupStep[] = ["project", ...(env ? ["env" as const] : []), ...(install ? ["install" as const] : [])];
    const setup: Setup = {
      ...{ id, project: name, folder: plainPath(folder!), from: this.#options.nameOf(from) },
      ...{ is: "going", steps: steps.map((kind) => ({ kind, is: "next" })), startedAt: Date.now() },
    };
    this.#jobs.set(id, { ...bring, setup, isForChat });
    this.#change(id, {});
    this.#run(id);
    return this.get(id)!;
  }

  /** Goes on with what failed or was stopped, from where it was. */
  again(id: string): void {
    const setup = this.get(id);
    if (setup?.is === "failed" || setup?.is === "stopped") this.#run(id);
  }

  /** It is good as it is, without the steps that are left. Not without the project itself. */
  anyway(id: string): void {
    const setup = this.get(id);
    if (!setup || setup.is === "done") return;
    if (setup.steps[0]?.is !== "done") throw new Error(`${setup.project} is not here yet`);
    this.#running.get(id)?.abort();
    this.#end(
      id,
      setup.steps.map((step) => (step.is === "done" ? step : { ...step, is: "skipped" })),
    );
  }

  /** What an agent is to be told of the dependencies that could not be installed. */
  toFix(id: string): string {
    const job = this.#jobs.get(id);
    if (job?.setup.why?.kind !== "install") throw new Error("There is nothing to fix any more");
    const { command } = job.setup;
    const said = job.output?.trim();
    // A longer fence than any in it.
    const fence = "`".repeat(Math.max(3, ...[...(said ?? "").matchAll(/`+/g)].map(([one]) => one.length + 1)));
    return [
      `The dependencies of this project could not be installed on this computer: \`${command}\` failed. Find out why, fix it, and install them.`,
      ...(said ? [`It said:\n${fence}\n${said}\n${fence}`] : []),
    ].join("\n\n");
  }

  stop(id: string): void {
    const setup = this.get(id);
    if (!setup || setup.is === "done" || setup.is === "stopped") return;
    this.#running.get(id)?.abort();
    this.#change(id, { is: "stopped", why: undefined, steps: setup.steps.map(notGoing("next")) });
  }

  async installGit(id: string): Promise<void> {
    const why = this.get(id)?.why;
    if (why?.kind !== "git" || !this.#machine.installGit) throw new Error("Git cannot be installed from here");
    await this.#machine.installGit();
    if (this.get(id)?.why?.kind !== "git") return;
    this.#change(id, { why: { ...why, installing: true } });
    this.#lookAgain();
  }

  /** The chat is gone that it was for. What is laid out stays. */
  drop(id: string): void {
    const job = this.#jobs.get(id);
    if (!job) return;
    this.#running.get(id)?.abort();
    this.#jobs.delete(id);
    clearTimeout(this.#telling.get(id));
    this.#telling.delete(id);
    rmSync(join(this.#folder, id), { recursive: true, force: true });
    const { folder, is } = job.setup;
    if (job.setup.steps[0]?.is !== "done") {
      rmSync(comingBeside(folder, COMING, id), { recursive: true, force: true });
      if (isEmptyFolder(folder)) rmdirSync(folder);
    }
    if (is !== "done") this.#letGo(job);
  }

  /** Something changed in which computers are there. */
  look(): void {
    for (const { setup, from } of this.#jobs.values())
      if (setup.is === "waiting" && this.#options.isOnline(from)) this.#run(setup.id);
  }

  close(): void {
    this.#isClosed = true;
    clearTimeout(this.#again);
    for (const timer of this.#telling.values()) clearTimeout(timer);
    for (const stop of this.#running.values()) stop.abort();
  }

  /** While one waits for a computer, or for Git to be there. */
  #lookAgain(): void {
    clearTimeout(this.#again);
    const isWaiting = ({ setup }: Job) =>
      setup.is === "waiting" || (setup.is === "failed" && setup.why?.kind === "git" && setup.why.installing === true);
    if (this.#isClosed || ![...this.#jobs.values()].some(isWaiting)) return;
    this.#again = setTimeout(() => void this.#lookNow(), this.#machine.againMs).unref();
  }

  async #lookNow(): Promise<void> {
    this.look();
    const forGit = [...this.#jobs.values()].filter(({ setup }) => setup.why?.kind === "git" && setup.why.installing);
    if (forGit.length > 0 && (await this.#machine.hasGit().catch(() => false)))
      for (const { setup } of forGit) if (setup.why?.kind === "git") this.#run(setup.id);
    this.#lookAgain();
  }

  #fileOf(id: string): string {
    return join(this.#folder, id, "setup.json");
  }

  #save(id: string): void {
    const job = this.#jobs.get(id);
    if (job && !this.#isClosed) replaceFile(this.#fileOf(id), JSON.stringify(job));
  }

  #change(id: string, change: Partial<Setup>): void {
    const job = this.#jobs.get(id);
    if (!job || this.#isClosed) return;
    job.setup = { ...job.setup, ...change };
    this.#save(id);
    this.#tell(id);
  }

  #step(id: string, kind: SetupStep, is: Setup["steps"][number]["is"], change: Partial<Setup> = {}): void {
    const setup = this.get(id);
    if (setup)
      this.#change(id, { steps: setup.steps.map((step) => (step.kind === kind ? { ...step, is } : step)), ...change });
  }

  #tell(id: string): void {
    clearTimeout(this.#telling.get(id));
    this.#telling.delete(id);
    const setup = this.get(id);
    if (setup && !this.#isClosed) this.#options.onChange(setup);
  }

  #arrived(id: string, arrived: number): void {
    const job = this.#jobs.get(id);
    if (!job) return;
    job.setup = { ...job.setup, arrived };
    if (!this.#telling.has(id)) this.#telling.set(id, setTimeout(() => this.#tell(id), TOLD_MS).unref());
  }

  #end(id: string, steps: Setup["steps"]): void {
    this.#change(id, { is: "done", why: undefined, steps, endedAt: Date.now() });
  }

  #run(id: string): void {
    if (this.#isClosed || !this.#jobs.has(id)) return;
    const before = this.#running.get(id);
    // One that is just being stopped goes on after that.
    if (before?.signal.aborted) this.#change(id, { is: "going", why: undefined });
    if (before) return;
    const stop = new AbortController();
    this.#running.set(id, stop);
    this.#options.stayAwake(id, true);
    const { is } = this.get(id)!;
    // One that waits says so until the other computer has answered.
    if (is !== "waiting") this.#change(id, { is: "going", why: undefined });
    void this.#work(id, stop.signal)
      .catch((error: unknown) => {
        if (stop.signal.aborted) return;
        const setup = this.get(id)!;
        if (error instanceof Away) return this.#change(id, { is: "waiting", steps: setup.steps.map(notGoing("next")) });
        const why = error instanceof Failed ? error.why : { kind: "other" as const, words: wordsOf(error) };
        this.#change(id, { is: "failed", why, steps: setup.steps.map(notGoing("failed")) });
      })
      .finally(() => {
        this.#running.delete(id);
        this.#options.stayAwake(id, false);
        // It was asked for again while it stopped.
        if (stop.signal.aborted && this.get(id)?.is === "going") this.#run(id);
        this.#lookAgain();
      });
  }

  async #work(id: string, signal: AbortSignal): Promise<void> {
    const work = { project: this.#bring, env: this.#bringEnv, install: this.#install };
    for (const { kind } of this.get(id)!.steps) {
      const step = this.get(id)?.steps.find((one) => one.kind === kind);
      if (!step || step.is === "done" || step.is === "skipped") continue;
      if (this.get(id)!.is === "going") this.#step(id, kind, "going");
      const is = await work[kind].call(this, this.#jobs.get(id)!, signal);
      signal.throwIfAborted();
      this.#step(id, kind, is, { is: "going" });
    }
    this.#end(id, this.get(id)!.steps);
  }

  /** Something of the other computer: what fails because that is not there is only put off. */
  async #from<T>(job: Job, signal: AbortSignal, ask: () => Promise<T>): Promise<T> {
    signal.throwIfAborted();
    if (!this.#options.isOnline(job.from)) throw new Away();
    let answer: T;
    try {
      answer = await untilAborted(ask(), signal);
    } catch (error) {
      signal.throwIfAborted();
      // It heard, and said no.
      if (error instanceof Refused) throw error;
      throw new Away("", { cause: error });
    }
    const { id } = job.setup;
    if (this.get(id)?.is === "waiting")
      this.#change(id, {
        is: "going",
        steps: job.setup.steps.map((step, i, all) =>
          i === all.findIndex((one) => one.is === "next") ? { ...step, is: "going" } : step,
        ),
      });
    return answer;
  }

  async #bring(job: Job, signal: AbortSignal): Promise<"done"> {
    const { id, from, path, changes } = job;
    const { folder } = job.setup;
    const { hasGit, installGit } = this.#machine;
    if (!(await hasGit())) throw new Failed({ kind: "git", ...(installGit && { canInstall: true }) });
    const bundle = join(this.#folder, id, "project");
    let left = job.setup.left ?? [];
    // The node ended just after it was there.
    if (!(await isLaidOut(folder, id))) {
      for (let isSecond = false; ; isSecond = true) {
        const isKnown = job.packed !== undefined;
        job.packed ??= await this.#from(job, signal, () =>
          this.#options.ask(from, "project/pack", { id, path, changes }),
        );
        if (!isKnown) this.#change(id, { bytes: job.packed.bytes, arrived: 0 });
        try {
          await this.#fetch(job, job.packed, bundle, signal);
          break;
        } catch (error) {
          // It is not there any more, or another one: once more from the beginning.
          if (!(error instanceof Refused) || isSecond || !isKnown) throw error;
          job.packed = undefined;
          rmSync(bundle, { force: true });
        }
      }
      try {
        const coming = comingBeside(folder, COMING, id);
        const laid = await layOut({ folder, coming, file: bundle, id, signal }, job.packed);
        left = [...job.packed.left, ...laid.left];
      } catch (error) {
        if (isFull(error)) throw await this.#noRoom(job, bundle);
        throw error;
      }
    }
    this.#change(id, { ...(left.length > 0 && { left }) });
    this.#step(id, "project", "done", { is: "going" });
    await isKnownNow(folder);
    rmSync(bundle, { force: true });
    this.#letGo(job);
    return "done";
  }

  /** What it still needs: what is to come, and room for that and the files once they are laid out. */
  async #noRoom({ packed, setup }: Job, bundle: string): Promise<Failed> {
    const has = statSync(bundle, { throwIfNoEntry: false })?.size ?? 0;
    const { bytes = 0, size = 0 } = packed ?? {};
    const needs = Math.max(0, bytes - has) + bytes + size + SPARE;
    return new Failed({ kind: "room", needs, free: await this.#machine.free(thereAbove(setup.folder)) });
  }

  /** Gets it piece by piece, in their order: what is there of the last time stays. */
  async #fetch(job: Job, { path, version, bytes }: PackedProject, bundle: string, signal: AbortSignal): Promise<void> {
    mkdirSync(dirname(bundle), { recursive: true, mode: 0o700 });
    const { why } = await this.#noRoom(job, bundle);
    if (why.kind === "room" && why.needs > why.free) throw new Failed(why);
    const file = await open(bundle, "a", 0o600);
    const coming: Promise<Uint8Array>[] = [];
    try {
      let there = (await file.stat()).size;
      if (there > bytes) {
        await file.truncate(0);
        there = 0;
      }
      this.#arrived(job.id, there);
      for (let next = there; there < bytes;) {
        while (coming.length < AT_ONCE && next < bytes) {
          const which = { path, version, from: next, bytes: Math.min(MOST_PIECE, bytes - next) };
          const piece = this.#from(job, signal, () => this.#options.piece(job.from, which));
          // One before it may fail first.
          piece.catch(() => {});
          coming.push(piece);
          next += which.bytes;
        }
        const piece = await coming.shift()!;
        if (piece.length !== Math.min(MOST_PIECE, bytes - there)) throw new Away();
        signal.throwIfAborted();
        await file.appendFile(piece);
        there += piece.length;
        this.#arrived(job.id, there);
      }
      await file.sync();
    } catch (error) {
      if (isFull(error)) throw await this.#noRoom(job, bundle);
      throw error;
    } finally {
      await file.close();
    }
  }

  async #bringEnv(job: Job, signal: AbortSignal): Promise<"done"> {
    const files = await this.#from(job, signal, () => this.#options.ask(job.from, "project/env", { path: job.path }));
    const { left } = await putEnv(
      job.setup.folder,
      files.map((file) => ({ ...file, hash: "" })),
    );
    if (left.length > 0) this.#change(job.id, { left: [...(this.get(job.id)?.left ?? []), ...left] });
    return "done";
  }

  async #install(job: Job, signal: AbortSignal): Promise<"done" | "skipped"> {
    const { folder } = job.setup;
    const command = installOf(folder, job.within);
    if (command === undefined) return "skipped";
    this.#change(job.id, { command });
    const within = join(folder, job.within);
    const at = existsSync(within) ? within : folder;
    if (job.installing) await endLeft(job.installing);
    signal.throwIfAborted();
    const putBack = keepLock(folder, job.within, join(this.#folder, job.id, "lock"));
    const started = async (pid: number) => {
      const since = await begun(pid);
      if (since === undefined || signal.aborted) return;
      job.installing = { pid, since };
      this.#save(job.id);
    };
    const how = { ms: INSTALL_MS, signal, end: true, started: (pid: number) => void started(pid) };
    const { stdout, stderr, code } = await runOnce(command, at, how);
    putBack();
    job.installing = undefined;
    signal.throwIfAborted();
    job.output = undefined;
    // Undefined: it ended, and nobody knows how.
    if (code === 0 || code === undefined) return "done";
    const output = Bun.stripANSI(`${stdout}\n${stderr}`).trim();
    job.output = output.slice(-MOST_OUTPUT);
    const program = command.split(" ")[0]!;
    const isMissing = code === 127 || (isWindows && find(program) === undefined);
    const lines = output.split("\n").map((line) => line.trim());
    const said = lines.findLast((line) => line !== "" && !/^Exit code \d+$/.test(line))?.slice(0, LONGEST_SAID);
    throw new Failed({ kind: "install", ...(isMissing ? { missing: program } : { said }) });
  }

  /** The other computer does not have to keep it any longer. It does so by itself when it does not hear this. */
  #letGo({ id, from }: Job): void {
    if (this.#options.isOnline(from)) void this.#options.ask(from, "project/packed", { id }).catch(() => {});
  }
}

const notGoing =
  (is: "next" | "failed") =>
  (step: Setup["steps"][number]): Setup["steps"][number] =>
    step.is === "going" ? { ...step, is } : step;

const wordsOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

const isFull = (error: unknown): boolean =>
  (error as NodeJS.ErrnoException).code === "ENOSPC" || /no space left|disk full/i.test(wordsOf(error));

function untilAborted<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
  const { promise, reject } = Promise.withResolvers<never>();
  const stop = () => reject(signal.reason);
  signal.addEventListener("abort", stop, { once: true });
  return Promise.race([work, promise]).finally(() => signal.removeEventListener("abort", stop));
}
