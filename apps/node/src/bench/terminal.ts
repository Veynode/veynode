import type { TerminalOutput } from "@veynode/protocol";
import type { Subprocess } from "bun";
import { closeSync, statSync, writeSync } from "node:fs";
import { homedir } from "node:os";

import { codeOf, isWindows, outside, ownEnvironment, shellCommand } from "../programs";
import { Hidden } from "./hidden";
import { plainText } from "./plain-text";
import { type Grid, Tail } from "./tail";
import { TerminalTitle } from "./terminal-title";
import { type Reading, readingOf } from "./windows-console";

/** What a page may have on its way to it, not yet dealt with. */
const WINDOW = 256 * 1024;
const MOST_AT_ONCE = 64 * 1024;
/** Programs print a few bytes at a time. They are sent together, as often as a screen is drawn. */
const GATHER_MS = 16;
/** More than this at once is part of a picture, and the rest of it is on its way. Less answers a key: it goes at once. */
const ANSWER_BYTES = 256;
/** A program can say where its picture starts and ends. A page draws nothing while it has only a part of one. */
const PICTURE_START = Buffer.from("\x1b[?2026h");
const PICTURE_END = Buffer.from("\x1b[?2026l");
/** A whole one waits only for what comes right after it, such as the cursor. */
const PICTURE_MS = 2;
/** A shell that ends sooner than this would only end again, so no other starts by itself. */
const SHORTEST_MS = 2000;
/** How long a full-screen program is given to notice that its size changed. */
const NUDGE_MS = 100;
/** Programs animate spinners in their title: tell at most this often, with the last one always sent. */
const TITLE_MS = 2000;

/** Of a terminal's local flags: what is typed is printed, and it comes line by line. */
const ECHO = 0x8;
const LINES = process.platform === "darwin" ? 0x100 : 0x2;
/** Where sudo prints a star for each letter it reads, as a shell does with what it prints itself. */
const SUDO = /^\[sudo\b/;
/**
 * On Windows most programs that ask for a secret read key by key, as one does that has the whole screen. So there the
 * line has to say that it asks.
 */
const ASKS = /(password|passphrase|passcode|token|secret|\bpin\b|\bkey\b).*[:?]\s*\**$/i;
const LAST_LINE = 1024;
/** The last words of a command come right after its end, or just before: it is over once nothing came for so long. */
const LAST_WORDS_MS = 50;
/** What it left behind may go on printing. */
const LAST_WORDS_MOST_MS = 500;
/** Ctrl+C, which is no answer to anything. */
const INTERRUPT = "\x03";
/**
 * Starts a command once a line comes on its fourth channel. One that ended before Bun watches it would stop this whole
 * process for good on a Mac, and every terminal with it: Bun then waits for its end and does nothing else, and its end
 * waits until somebody has read what it printed.
 */
const ONCE_WATCHED = ["/bin/sh", "-c", 'read -r _ <&3; exec 3<&-; exec "$@"', "sh"];
/** As large as that is a terminal in which commands run and that nobody has looked at yet. */
const UNSEEN: Grid = { cols: 120, rows: 30 };

export type { Grid };

/** A page that shows the terminal. */
type Watcher = Grid & {
  send: (output: TerminalOutput) => void;
  at: number;
  /** The size it draws it with: that of when this was printed. */
  told: Grid;
  /** Where the terminal was when it came. What was printed before has had its answers. */
  joined: number;
  underway: number;
};

/** A command that has a terminal of its own, and what it is run with. `shown`: as it stands above what it prints. */
export type Command = { command: string[]; shown: string; cwd: string; env: Record<string, string | undefined> };

/** The last command: from where on it printed, up to where once it is over, and how it ended, where that is known. */
type Run = { from: number; until?: number; code?: number | undefined; hadSecret: boolean };

/** How a command is doing. `output`: what it has printed from a place on. `isCut`: more than is still there. */
export type Ran = {
  from: number;
  end: number;
  isOver: boolean;
  code?: number | undefined;
  askedAt?: number | undefined;
  output?: string;
  isCut?: boolean;
};

/** What a page can do with a terminal it shows. */
export type Watching = {
  type: (bytes: Uint8Array) => void;
  resize: (grid: Grid) => void;
  ack: (bytes: number) => void;
  leave: () => void;
  /** Whether a message to `type` is something a person has just done, and not what a page says by itself. */
  isDeed?: (message: Uint8Array) => boolean;
};

/**
 * A shell in a terminal of its own. It starts with the first page that shows it, and goes on without one. When it ends
 * another starts: at once if a page shows it, or with the next page that does. One of an agent has no shell that waits:
 * there commands run, one after the other (`run`), each in a session of its own. So what one was allowed, such as by
 * the password for sudo, the next is not.
 */
export class Terminal {
  readonly #command: string[];
  readonly #cwd: string;
  readonly #onEnd: () => void;
  readonly #onTitle: (title: string) => void;
  readonly #shortest: number;
  readonly #titleMs: number;
  readonly #watchers = new Set<Watcher>();
  #process: Subprocess | undefined;
  #running = false;
  /** No other starts by itself. */
  #ended = false;
  #startedAt = 0;
  #tail = new Tail(clock());
  #grid: Grid = { cols: 80, rows: 24 };
  /** Who typed last: it sets the size, and its emulator answers the programs. */
  #driver: Watcher | undefined;
  #sending: Timer | undefined;
  #sendingAt = 0;
  #sentAt = 0;
  /** How far it may be sent. */
  #ready = this.#tail.end;
  /** Where a picture starts of which nothing may be sent yet, as it has not ended. */
  #picture: number | undefined;
  #nudge: Timer | undefined;
  /** What was typed in for programs that do not show it. One may print it all the same. */
  readonly #hidden = new Hidden();
  readonly #titles = new TerminalTitle();
  #title: string | undefined;
  #toldTitle: string | undefined;
  #titleAt = -Infinity;
  #tellingTitle: Timer | undefined;
  #run: Run | undefined;
  /** What has ended, and may still have something to say. */
  #ending: Subprocess | undefined;
  /** Only commands run in it: no page starts a shell there. */
  isForCommands = false;

  /** `onEnd`: its shell ended as soon as it had started, and it takes `restart` to have another. */
  constructor(
    cwd: string,
    onEnd: () => void,
    command = shellCommand(),
    shortest = SHORTEST_MS,
    onTitle: (title: string) => void = () => {},
    titleMs = TITLE_MS,
  ) {
    this.#command = command;
    this.#cwd = cwd;
    this.#onEnd = onEnd;
    this.#onTitle = onTitle;
    this.#shortest = shortest;
    this.#titleMs = titleMs;
  }

  get running(): boolean {
    return this.#running;
  }

  /** Its shell ended as soon as it had started, and no other starts by itself. */
  get ended(): boolean {
    return this.#ended;
  }

  /** What a program last set as the title. Empty when cleared, undefined when never set. */
  get title(): string | undefined {
    return this.#title;
  }

  watch(after: number, grid: Grid, send: (output: TerminalOutput) => void): Watching {
    if (!this.#running && !this.#ended && !this.isForCommands) this.#startAgain(grid);
    const watcher: Watcher = { ...grid, send, at: after, told: grid, joined: this.#tail.end, underway: 0 };
    this.#watchers.add(watcher);
    if (this.#watchers.size === 1) this.#follow(watcher);
    // The size, also when there is nothing to show.
    this.#tell(watcher);
    this.#sendSoon();
    return {
      type: (bytes) => {
        if (!this.#running) return;
        this.#follow(watcher);
        if (this.#run && !this.#run.hadSecret && this.asksAt !== undefined) this.#run.hadSecret = true;
        this.#process?.terminal?.write(new Uint8Array(bytes));
      },
      resize: ({ cols, rows }) => {
        Object.assign(watcher, { cols, rows });
        if (this.#driver === watcher) this.#follow(watcher);
      },
      ack: (bytes) => {
        watcher.underway -= bytes;
        // It may be behind: each wait would let the tail run away from it.
        this.#send(watcher);
      },
      leave: () => {
        this.#watchers.delete(watcher);
        if (this.#driver !== watcher) return;
        this.#driver = undefined;
        const [other, ...more] = this.#watchers;
        if (other && more.length === 0) this.#follow(other);
      },
    };
  }

  /** All it still has of what was printed. Unlike a page, who reads it neither starts a shell nor sets the size. */
  read(): string {
    const tail = this.#tail;
    return this.#hidden.clean(tail.opening + Buffer.from(tail.read(tail.start, Infinity)).toString());
  }

  /** Where its output ends while a program in it reads what it does not show, such as a password. */
  get asksAt(): number | undefined {
    const reading = this.#reading();
    // Whatever is typed can be read there.
    if (!reading || reading.echo) return undefined;
    const tail = this.#tail;
    // A shell that waits for a command prints itself what is typed, and so do editors.
    if (!reading.lines) {
      const end = Buffer.from(tail.read(Math.max(tail.start, tail.end - LAST_LINE), LAST_LINE)).toString();
      if (!(isWindows ? ASKS : SUDO).test(plainText(end).lines.at(-1) ?? "")) return undefined;
    }
    return tail.end;
  }

  /** The shell, while whoever reads here edits a line itself: it does so at its prompt, and so do full-screen programs. */
  get reader(): number | undefined {
    const reading = this.#reading();
    if (!reading || reading.lines || !reading.alone) return undefined;
    // PowerShell leaves the echo on at its prompt, where it does nothing, and not while it reads a secret itself.
    return (isWindows ? this.asksAt === undefined : !reading.echo) ? this.#process?.pid : undefined;
  }

  /** On Windows: something runs in it, which would be lost with it. */
  get isBusy(): boolean {
    const reading = this.#reading();
    return reading !== undefined && this.reader === undefined;
  }

  /** `alone` is only known on Windows. Undefined: it is closed. */
  #reading(): Reading | undefined {
    const process = this.#process;
    if (!this.#running || !process?.terminal) return undefined;
    if (isWindows) return readingOf(process.pid);
    const flags = process.terminal.localFlags;
    return flags === 0 ? undefined : { echo: (flags & ECHO) !== 0, lines: (flags & LINES) !== 0, alone: true };
  }

  /** Types it for the program that asked at that place. False: that one does not wait for it any more. */
  enter(secret: string, askedAt: number): boolean {
    if (this.asksAt !== askedAt) return false;
    this.#hidden.add(secret);
    if (this.#run) this.#run.hadSecret = true;
    this.#process?.terminal?.write(`${secret}\r`);
    return true;
  }

  /** Runs a command below what is there already. */
  run({ command, shown, cwd, env }: Command): void {
    if (this.#running) throw new Error("Something runs in this terminal");
    const isNew = !this.isForCommands;
    this.isForCommands = true;
    if (isNew && !this.#driver) {
      this.#grid = UNSEEN;
      this.#tail.resize(UNSEEN);
    }
    this.#process?.terminal?.close();
    this.#picture = undefined;
    // What it is, and not what it would do here.
    // oxlint-disable-next-line no-control-regex -- Control characters are what it takes away.
    const plain = shown.replace(/[\x00-\x09\x0b-\x1f\x7f-\x9f]/g, " ").replaceAll("\n", "\r\n  ");
    this.#say(`${this.#tail.calming}${faint(`$ ${plain}`)}\r\n`);
    this.#run = { from: this.#tail.end, hadSecret: false };
    try {
      this.#start(this.#grid, { command, cwd, env });
    } catch (error) {
      this.#isOver(undefined);
      throw error;
    }
  }

  /** How the last command is doing. `from`: what it has printed since there is wanted too. */
  ran(from?: number): Ran | undefined {
    const run = this.#run;
    if (!run) return undefined;
    const tail = this.#tail;
    const end = run.until ?? tail.end;
    const isOver = run.until !== undefined;
    const ran: Ran = { from: run.from, end, isOver, code: run.code, askedAt: isOver ? undefined : this.asksAt };
    if (from === undefined) return ran;
    const start = Math.min(Math.max(from, run.from, tail.start), Math.max(end, tail.start));
    const output = this.#hidden.clean(Buffer.from(tail.read(start, Math.max(0, end - start))).toString());
    return { ...ran, output, isCut: tail.start > Math.max(from, run.from) };
  }

  /**
   * Types for an agent into the command that runs. Not where that asks for what it does not show, and not once it was
   * told such a thing: whoever has given a password has given it to that command, and not to what is typed after it.
   */
  typeIn(text: string): "typed" | "over" | "secret" {
    if (!this.#running || !this.#run) return "over";
    if (text !== INTERRUPT && (this.#run.hadSecret || this.asksAt !== undefined)) return "secret";
    this.#process?.terminal?.write(text);
    return "typed";
  }

  restart(): void {
    if (this.isForCommands) return;
    if (!this.#running) this.#startAgain(this.#grid);
  }

  /** Closes the terminal, which hangs up on the shell and on what runs in it. */
  end(): void {
    this.#running = false;
    this.#ended = true;
    clearTimeout(this.#sending);
    clearTimeout(this.#nudge);
    clearTimeout(this.#tellingTitle);
    this.#watchers.clear();
    // An older Windows waits with the one until the other is over.
    if (isWindows) this.#process?.kill();
    this.#process?.terminal?.close();
    if (!isWindows) this.#process?.kill("SIGHUP");
  }

  #startAgain(grid: Grid): void {
    // What was left running by the shell before goes with its terminal.
    this.#process?.terminal?.close();
    this.#start(grid);
    this.#tail = new Tail(Math.max(this.#tail.end + 1, clock()), grid);
    this.#ready = this.#tail.end;
    this.#picture = undefined;
    this.#resetTitle();
    for (const watcher of this.#watchers) watcher.joined = this.#tail.start;
    this.#sendSoon();
  }

  #start({ cols, rows }: Grid, run?: Omit<Command, "shown">): void {
    const waits = run !== undefined && !isWindows;
    const command = outside(run?.command ?? this.#command);
    const process: Subprocess = Bun.spawn(waits ? [...ONCE_WATCHED, ...command] : command, {
      ...(waits && { stdio: ["inherit", "inherit", "inherit", "pipe"] as const }),
      // Its tab may have outlived the folder. A command is run in no other.
      cwd: run?.cwd ?? (statSync(this.#cwd, { throwIfNoEntry: false })?.isDirectory() ? this.#cwd : homedir()),
      env: environment(run?.env),
      terminal: {
        cols,
        rows,
        data: (_, bytes) => {
          if (this.#process !== process) return;
          this.#printed(bytes);
        },
        // Bun misses the end of a program now and then, but not that nothing has the terminal open any more.
        exit: () => {
          if (run) void codeOf(process).then(() => this.#endsSoon(process));
        },
      },
      onExit: (): void => {
        if (this.#process !== process || !this.#running) return;
        if (run) return this.#endsSoon(process);
        this.#running = false;
        if (performance.now() - this.#startedAt >= this.#shortest) {
          if (this.#watchers.size === 0) {
            this.#resetTitle();
            return;
          }
          try {
            return this.#startAgain(this.#grid);
          } catch {
            // Its folder is gone, for one.
          }
        }
        // Its last words may still come: they say why.
        this.#ended = true;
        this.#onEnd();
      },
    });
    this.#process = process;
    this.#grid = { cols, rows };
    this.#running = true;
    this.#ended = false;
    this.#startedAt = performance.now();
    if (waits) letGo(process.stdio[3]);
  }

  /** The command has ended. What it printed last may still be on its way. */
  #endsSoon(process: Subprocess): void {
    if (this.#ending === process) return;
    this.#ending = process;
    const since = performance.now();
    const look = (before: number) =>
      setTimeout(() => {
        if (this.#process !== process || !this.#running) return;
        const { end } = this.#tail;
        if (end > before && performance.now() - since < LAST_WORDS_MOST_MS) return void look(end);
        // With what it has left running.
        process.terminal?.close();
        this.#running = false;
        this.#isOver(process.exitCode ?? undefined);
      }, LAST_WORDS_MS);
    look(this.#tail.end);
  }

  #isOver(code: number | undefined): void {
    const { end } = this.#tail;
    Object.assign(this.#run!, { until: end, code });
    this.#picture = undefined;
    this.#resetTitle();
    const isLineOpen = end > this.#run!.from && this.#tail.read(end - 1, 1)[0] !== 0x0a;
    const how = code === 0 ? "" : `${faint(code === undefined ? "Ended" : `Ended with ${code}`)}\r\n`;
    this.#say(`${this.#tail.calming}${isLineOpen ? "\r\n" : ""}${how}`);
  }

  /** Words of its own, between what programs print. */
  #say(text: string): void {
    this.#tail.append(Buffer.from(text));
    this.#sendSoon();
  }

  #printed(bytes: Uint8Array): void {
    const title = this.#titles.feed(bytes);
    if (title !== undefined) this.#setTitle(title);
    const before = this.#tail.end;
    this.#tail.append(bytes);
    const started = this.#tail.lastOf(PICTURE_START, before);
    const ended = this.#tail.lastOf(PICTURE_END, before);
    if (ended >= 0) this.#picture = undefined;
    if (started > ended) this.#picture ??= started;
    const isIdle = !this.#sending && performance.now() - this.#sentAt >= GATHER_MS;
    const isAnswer = isIdle && bytes.length <= ANSWER_BYTES && ended < 0 && this.#picture === undefined;
    if (isAnswer || this.#tail.end - this.#ready >= MOST_AT_ONCE) this.#sendAll();
    else this.#sendSoon(ended < 0 ? GATHER_MS : PICTURE_MS);
  }

  /** The terminal gets the size of this page. */
  #follow(watcher: Watcher): void {
    const { cols, rows } = watcher;
    const fits = cols === this.#grid.cols && rows === this.#grid.rows;
    if (fits && this.#driver === watcher) return;
    this.#driver = watcher;
    this.#grid = { cols, rows };
    if (!fits) this.#tail.resize(this.#grid);
    if (!fits && this.#running) this.#process?.terminal?.resize(cols, rows);
    for (const one of this.#watchers) this.#tell(one);
  }

  #tell(
    watcher: Watcher,
    bytes: Uint8Array = new Uint8Array(),
    answers = bytes.length === 0 && watcher === this.#driver,
  ): void {
    // A shell moves up by as many rows as it had printed. In another size these are more, or fewer, and what was
    // printed before would be lost: so a page has the size with each piece, also of what was printed long ago.
    if (bytes.length === 0) watcher.told = this.#sizeAt(watcher.at);
    watcher.underway += bytes.length;
    watcher.send({ position: watcher.at, ...watcher.told, answers, bytes });
  }

  #sendSoon(ms = GATHER_MS): void {
    const at = performance.now() + ms;
    if (this.#sending && this.#sendingAt <= at) return;
    clearTimeout(this.#sending);
    this.#sendingAt = at;
    this.#sending = setTimeout(() => this.#sendAll(), ms);
  }

  /** What is before an unfinished picture goes without it. One that takes longer than that goes in parts. */
  #sendAll(): void {
    clearTimeout(this.#sending);
    this.#sending = undefined;
    this.#sentAt = performance.now();
    const { end } = this.#tail;
    const isBefore = this.#picture !== undefined && this.#picture > this.#ready;
    this.#ready = isBefore ? this.#picture! : end;
    if (!isBefore) this.#picture = undefined;
    for (const watcher of this.#watchers) this.#send(watcher);
    if (this.#ready < end) this.#sendSoon();
  }

  #send(watcher: Watcher): void {
    const tail = this.#tail;
    // It was here in another shell's time, or it is too slow for what is printed: it goes on where the kept part starts.
    if (watcher.at < tail.start || watcher.at > tail.end) {
      watcher.at = tail.start;
      watcher.told = this.#sizeAt(watcher.at);
      this.#tell(watcher, Buffer.from(tail.opening));
      if (tail.torn) this.#redraw();
    }
    while (watcher.at < this.#ready && watcher.underway < WINDOW) {
      const isNew = watcher.at >= watcher.joined;
      const { until: resized, ...size } = tail.sizeAt(watcher.at);
      watcher.told = size;
      const until = Math.min(this.#ready, resized, isNew ? Infinity : watcher.joined);
      const most = Math.min(until, watcher.at + MOST_AT_ONCE);
      // Cut between two pictures: a page that always ends with a part of one would never draw.
      const ended = most < until ? tail.lastOf(PICTURE_END, watcher.at, most) : -1;
      const bytes = tail.read(watcher.at, (ended < 0 ? most : ended + PICTURE_END.length) - watcher.at);
      watcher.at += bytes.length;
      this.#tell(watcher, bytes, isNew && watcher === this.#driver);
    }
    const { cols, rows } = this.#sizeAt(watcher.at);
    if (cols !== watcher.told.cols || rows !== watcher.told.rows) this.#tell(watcher);
  }

  #sizeAt(position: number): Grid {
    const { cols, rows } = this.#tail.sizeAt(position);
    return { cols, rows };
  }

  /** A program draws its whole picture again when the size changes. */
  #redraw(): void {
    if (this.#nudge || !this.#running) return;
    this.#process?.terminal?.resize(this.#grid.cols, this.#grid.rows + 1);
    this.#nudge = setTimeout(() => {
      this.#nudge = undefined;
      this.#process?.terminal?.resize(this.#grid.cols, this.#grid.rows);
    }, NUDGE_MS);
  }

  #resetTitle(): void {
    this.#titles.reset();
    if (this.#title !== undefined && this.#title !== "") this.#setTitle("");
  }

  #setTitle(raw: string): void {
    const title = this.#hidden.clean(raw);
    this.#title = title;
    if (title === this.#toldTitle) {
      clearTimeout(this.#tellingTitle);
      this.#tellingTitle = undefined;
      return;
    }
    const wait = this.#titleMs - (performance.now() - this.#titleAt);
    if (wait <= 0) this.#tellTitle();
    else this.#tellingTitle ??= setTimeout(() => this.#tellTitle(), wait);
  }

  #tellTitle(): void {
    clearTimeout(this.#tellingTitle);
    this.#tellingTitle = undefined;
    if (this.#title === undefined || this.#title === this.#toldTitle) return;
    this.#toldTitle = this.#title;
    this.#titleAt = performance.now();
    this.#onTitle(this.#title);
  }
}

/** Where a terminal's positions start. It is later for each, also after the node has restarted. */
const clock = () => Date.now() * 4096;

/** Lets a command begin that waits for it. Bun leaves the channel open. */
function letGo(channel: unknown): void {
  if (typeof channel !== "number") return;
  try {
    writeSync(channel, "\n");
  } catch {
    // It was ended already.
  } finally {
    closeSync(channel);
  }
}

const faint = (text: string) => `\x1b[2m${text}\x1b[0m`;

const environment = (own = ownEnvironment()) => ({
  // A service has none, and then programs do not print letters outside ASCII.
  LANG: process.platform === "linux" ? "C.UTF-8" : "en_US.UTF-8",
  ...own,
  TERM: "xterm-256color",
  COLORTERM: "truecolor",
  // The emulator that draws it, of @wterm/ghostty. Programs go by the name: in a terminal it does not know Claude Code
  // draws its whole picture anew for each line it scrolls, and scrolls by jumps of its own.
  TERM_PROGRAM: "ghostty",
  TERM_PROGRAM_VERSION: "1.3.1",
});
