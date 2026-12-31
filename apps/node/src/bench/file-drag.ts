import type { DesktopHeld } from "@veynode/protocol";
import { dirname } from "node:path";

import { systemPath } from "../programs";

/** The engine has moved the pointer there by then. */
const POINTS_MS = 80;
const READY_MS = 5_000;
const LIFTED_MS = 1_500;
/** So long an app has files over it before they are let go: it has to say that it takes them. */
const OVER_MS = 350;
/** An app may ask the person first. */
const TAKEN_MS = 30_000;
/** What is held has to move for that, by so much of the screen. */
const STEPS = [0.002, 0.004, 0.004, 0.002, 0];
const STEP_MS = 10;
/** A mouse that rests says nothing, and the Finder opens a folder under it only while it hears of it. */
const STILL_MS = 100;
/** The same place once more counts for nothing: it is so much beside it each second time, which nobody sees. */
const ASIDE = 4 / 0xffff;
/** Before where a file is to come, in what the program says. */
const TO = "to ";
const LEFT = 1;
const ESCAPE = 41;

export type Point = { x: number; y: number };

/** Of screen-relay (its PROTOCOL.md, "Input"). `generation`: of the pictures the page sees. */
const MAGIC = 0x4e534c31;
const HEAD = 20;
const RECORD = 16;
const FRAME = 1;
const INPUT = 3;
const KEY_DOWN = 1;
const KEY_UP = 2;
const MOVE = 3;
const PRESS = 4;
const RELEASE = 5;
const RELEASE_ALL = 7;

const viewOf = ({ buffer, byteOffset, byteLength }: Uint8Array) => new DataView(buffer, byteOffset, byteLength);

/** Of the picture in this message, if there is one. */
export function generationIn(message: Uint8Array): number | undefined {
  return message.length > HEAD && message[5] === FRAME ? viewOf(message).getUint32(8) : undefined;
}

/** What a page does with its mouse, but not with its keys. */
export function pointingOf(message: Uint8Array): "moves" | "presses" | undefined {
  if (message.length <= HEAD || message[5] !== INPUT) return undefined;
  const type = message[HEAD]!;
  return type === MOVE ? "moves" : type === PRESS || type === RELEASE || type === RELEASE_ALL ? "presses" : undefined;
}

/** A key or the mouse in the person's hand. All are let go by a page that they merely leave. */
export function isByHand(message: Uint8Array): boolean {
  return message.length > HEAD && message[5] === INPUT && message[HEAD] !== RELEASE_ALL;
}

/** `code`: which key or button. */
export function inputOf(generation: number, type: number, code: number, at?: Point): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(HEAD + RECORD);
  const view = viewOf(bytes);
  view.setUint32(0, MAGIC);
  view.setUint8(4, 1);
  view.setUint8(5, INPUT);
  view.setUint32(8, generation);
  view.setUint32(16, RECORD);
  view.setUint8(HEAD, type);
  view.setUint16(HEAD + 2, code);
  const unit = (part: number) => Math.round(Math.max(0, Math.min(1, part)) * 0xffff);
  if (at) {
    view.setUint16(HEAD + 8, unit(at.x));
    view.setUint16(HEAD + 10, unit(at.y));
  }
  return bytes;
}

/** The mouse and the keys of a page that controls the screen. */
export type Hand = { generation: () => number | undefined; send: (message: Uint8Array<ArrayBuffer>) => void };
const handOf = ({ generation, send }: Hand) => {
  const now = generation();
  if (now === undefined) throw new Error("There is no picture of the screen yet");
  return (type: number, code: number, at?: Point) => send(inputOf(now, type, code, at));
};

/** `paths` are of this computer. `names`: files that come once it is known where to. */
export type Carried =
  | { paths: string[]; copies?: true | undefined }
  | { names: { name: string; folder?: true | undefined; picture?: string | undefined }[] };
/** `folder`: where files that are not here yet are to come. Without it the app does without them. */
export type Landed = { took: boolean; folder?: string | undefined };

/** The program while files are dragged with it. */
class Dragging {
  readonly #child: Bun.Subprocess<"pipe", "pipe", "ignore">;
  #count = 0;
  readonly #heard: string[] = [];
  #hears: (() => void) | undefined;
  #isOver = false;
  readonly #waits: string | undefined;

  /** `waits`: where files of another computer come first, if the program gives them to the app from there. */
  constructor(program: string, how: "give" | "take", waits?: string) {
    this.#waits = waits;
    const words = waits === undefined ? [how] : [how, waits];
    this.#child = Bun.spawn([program, ...words], { stdin: "pipe", stdout: "pipe", stderr: "ignore" });
    void this.#read();
  }

  get exited(): Promise<number> {
    return this.#child.exited;
  }

  begin(files: Carried): this {
    this.#count = "names" in files ? files.names.length : 0;
    // The shell of Windows makes nothing of a path with `/`, and the drag is refused.
    this.write(
      JSON.stringify("paths" in files ? { ...files, paths: files.paths.map((path) => systemPath(path)) } : files),
    );
    return this;
  }

  /** What became of them, within so many ms. */
  async landed(within: number): Promise<Landed> {
    const said = await this.next((line) => line === "took" || line === "refused", within);
    if (said !== "took") {
      this.end();
      return { took: false };
    }
    if (this.#count === 0) return { took: true };
    const folders = new Set<string>();
    for (let i = 0; i < this.#count; i++) {
      const line = await this.next((one) => one.startsWith(TO), i === 0 ? TAKEN_MS : READY_MS);
      if (line === undefined) break;
      folders.add(dirname((JSON.parse(line.slice(TO.length)) as { path: string }).path));
    }
    const [folder, ...others] = folders.size > 0 && this.#waits !== undefined ? [this.#waits] : folders;
    if (others.length > 0) {
      // Or it would wait for them.
      this.settle(false);
      throw new Error("That app wants each file in another place");
    }
    if (folder === undefined) this.end();
    return { took: true, folder };
  }

  /** The files are where the app wants them, or do not come. */
  settle(areThere: boolean): void {
    // It ends by itself, once the app has heard of it.
    void this.#say(areThere ? "done" : "failed", true);
  }

  end(): void {
    this.#child.kill();
  }

  write(line: string): void {
    void this.#say(line);
  }

  /** One that has ended meanwhile hears nothing any more: who waits for it is told so by `next`. */
  async #say(line: string, isLast = false): Promise<void> {
    const { stdin } = this.#child;
    try {
      await stdin.write(`${line}\n`);
      await (isLast ? stdin.end() : stdin.flush());
    } catch {}
  }

  async #read(): Promise<void> {
    let rest = "";
    for await (const text of this.#child.stdout.pipeThrough(new TextDecoderStream())) {
      const lines = (rest + text).split("\n");
      rest = lines.pop()!;
      this.#heard.push(...lines);
      this.#hears?.();
    }
    this.#isOver = true;
    this.#hears?.();
  }

  /** The next line of this kind. Those of another one are for who asks later. */
  async next(is: (line: string) => boolean, within: number): Promise<string | undefined> {
    const late = Date.now() + within;
    for (;;) {
      const i = this.#heard.findIndex(is);
      if (i >= 0) return this.#heard.splice(i, 1)[0];
      const left = late - Date.now();
      if (this.#isOver || left <= 0) return undefined;
      const { promise, resolve } = Promise.withResolvers<void>();
      this.#hears = resolve;
      const timer = setTimeout(resolve, left);
      await promise;
      clearTimeout(timer);
    }
  }
}

/**
 * Files that are dragged over the screen as if somebody there did it: the program has them under the pointer, and the
 * engine presses, moves and lets go. So the apps show where they would go, and the Finder opens folders.
 */
export class Carry {
  readonly #dragging: Dragging;
  readonly #hand: Hand;
  #since = 0;
  /** Whether they follow the pointer now. Until then it has to stay where it is. */
  readonly lifted: Promise<boolean>;
  isLifted = false;
  /** The button is up: from then on only the app under them has them. */
  isDropped = false;

  /** `waits`: as in `DragOut`. */
  constructor(program: string, hand: Hand, files: Carried, at: Point, waits?: string) {
    this.#hand = hand;
    handOf(hand)(MOVE, 0, at);
    this.#dragging = new Dragging(program, "give", waits).begin(files);
    this.lifted = this.#lift(at).catch(() => false);
  }

  /** The app has all that it wants of them, or gets nothing. */
  get exited(): Promise<number> {
    return this.#dragging.exited;
  }

  /** The page has moved its pointer, and they go along. */
  moved(message: Uint8Array): void {
    const view = viewOf(message);
    this.#at = { x: view.getUint16(HEAD + 8) / 0xffff, y: view.getUint16(HEAD + 10) / 0xffff };
  }

  /** `at` undefined: they are given up, and stay where they are. */
  async letGo(at: Point | undefined): Promise<Landed> {
    if (!(await this.lifted)) {
      this.end();
      return { took: false };
    }
    clearInterval(this.#still);
    const tell = handOf(this.#hand);
    if (at === undefined) {
      this.#dragging.write("give up");
      tell(KEY_DOWN, ESCAPE);
      tell(KEY_UP, ESCAPE);
      await Bun.sleep(POINTS_MS);
      tell(RELEASE, LEFT, this.#at);
      this.end();
      return { took: false };
    }
    try {
      const left = Math.max(OVER_MS - (performance.now() - this.#since), 0);
      for (const step of STEPS) {
        tell(MOVE, 0, { x: at.x + (at.x > 0.5 ? -step : step), y: at.y });
        await Bun.sleep(Math.max(left / STEPS.length, STEP_MS));
      }
    } finally {
      tell(RELEASE, LEFT, at);
      this.isDropped = true;
    }
    return await this.#dragging.landed(TAKEN_MS);
  }

  /** The files are where the app wants them, or do not come. */
  settle(areThere: boolean): void {
    this.#dragging.settle(areThere);
  }

  end(): void {
    clearInterval(this.#still);
    this.#dragging.end();
  }

  #at: Point = { x: 0, y: 0 };
  #still: Timer | undefined;

  async #lift(at: Point): Promise<boolean> {
    this.#at = at;
    const word = (one: string) => one === "refused" || one === "ready" || one === "lifted";
    if ((await this.#dragging.next(word, READY_MS)) !== "ready") return false;
    const tell = handOf(this.#hand);
    tell(PRESS, LEFT, at);
    this.isLifted = (await this.#dragging.next(word, LIFTED_MS)) === "lifted";
    if (!this.isLifted) tell(RELEASE, LEFT, at);
    else {
      let aside = 0;
      this.#still = setInterval(() => {
        aside = aside === 0 ? (this.#at.x > 0.5 ? -ASIDE : ASIDE) : 0;
        tell(MOVE, 0, { x: this.#at.x + aside, y: this.#at.y });
      }, STILL_MS);
    }
    this.#since = performance.now();
    return this.isLifted;
  }
}

/** So long somebody may hold them before they let go. */
const HELD_MS = 600_000;

/**
 * Files that the person at this computer drags out of a page of Veynode: from where the pointer has left it they are
 * dragged by the program, to the Finder or any app here.
 */
export class DragOut {
  readonly #dragging: Dragging;

  /**
   * The program takes a moment to start, and somebody may be quick: so it is before they leave the page. `waits`: the
   * folder where files of another computer come first. On a Mac the app names its own.
   */
  constructor(program: string, waits?: string) {
    this.#dragging = new Dragging(program, "take", waits);
  }

  /** The app has all that it wants of them, or gets nothing. */
  get exited(): Promise<number> {
    return this.#dragging.exited;
  }

  /** False when the button was up already. */
  async lift(files: Carried): Promise<boolean> {
    this.#dragging.begin(files);
    const said = await this.#dragging.next((one) => one === "refused" || one === "lifted", READY_MS);
    if (said !== "lifted") this.end();
    return said === "lifted";
  }

  /** What became of them once they are let go. */
  async landed(): Promise<Landed> {
    return await this.#dragging.landed(HELD_MS);
  }

  /** The pointer is over the page again, or has left it once more. What is let go there is not for the page twice. */
  isBack(isBack: boolean): void {
    this.#dragging.write(isBack ? "back" : "away");
  }

  settle(areThere: boolean): void {
    this.#dragging.settle(areThere);
  }

  end(): void {
    this.#dragging.end();
  }
}

/**
 * Takes the files that are being dragged there out of the page's hand on that screen. None: it drags no files. `covers`:
 * the program is under the pointer until the button is up, and takes nothing, as on Windows and Linux.
 */
export async function takeFiles(program: string, hand: Hand, at: Point, covers = false): Promise<DesktopHeld> {
  const tell = handOf(hand);
  const child = Bun.spawn([program, "held"], { stdin: "ignore", stderr: "ignore", timeout: READY_MS });
  let said = "";
  for await (const text of child.stdout.pipeThrough(new TextDecoderStream())) if ((said += text).includes("\n")) break;
  const held = JSON.parse(said) as DesktopHeld;
  if (held.paths.length === 0) return held;
  if (covers) {
    tell(MOVE, 0, at);
    await Bun.sleep(POINTS_MS);
    tell(RELEASE, LEFT, at);
    return held;
  }
  // Given up before the button is let go, they stay where they are.
  tell(KEY_DOWN, ESCAPE);
  tell(KEY_UP, ESCAPE);
  await Bun.sleep(POINTS_MS);
  tell(RELEASE, LEFT, at);
  return held;
}
