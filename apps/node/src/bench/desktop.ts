import type { DesktopHeld, DesktopPicture, DesktopShown, DesktopWindow } from "@veynode/protocol";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, relative } from "node:path";

import { isWindows, keepPrivate, ofWindows } from "../programs";
import { onceFreeSync } from "../store/held";
import { listDisplays } from "./displays";
import { holdDisplay, wakeDisplay } from "./mac-display";
import { isLocked, type Unlock } from "./unlock";
import { recordWindow } from "./window-watch";
import {
  type Carried,
  Carry,
  DragOut,
  generationIn,
  type Hand,
  type Landed,
  type Point,
  pointingOf,
  takeFiles,
} from "./file-drag";
import { WaitingRoom } from "./waiting-room";
import { Voice } from "./microphone";
import { isSpeech, pcmOf, Speech } from "./speech";
import type { Watching } from "./terminal";
import { listWindows, pictureOfScreen, pictureOfWindow } from "./windows";

/** An engine nobody watches this long is stopped, and the computer stops recording its screen. */
const IDLE_MS = 30_000;
const START_MS = 8_000;
const LOCK_LOOK_MS = 1_000;
/** Small windows left alone get fewer pictures again only after this long: the person may go back to all of the screen. */
const ALONE_MS = 30_000;
/**
 * So long a page still has the control after its stream has ended by itself, for it asks for the next one. It hears of
 * the end only after the pictures that were on their way, which on a slow line takes some seconds.
 */
const AWAY_MS = 15_000;
/** Who watches an agent sees a display at least this long before it is another one: each begins a new stream. */
const STAY_MS = 5_000;
/** Pages that ask for a picture of the screen within this get the same one. */
const SAME_MS = 5_000;
/** The longer side of that picture, in px. Sharp enough for a card on any screen, and less than 100 KB. */
const PICTURE = 800;
/** Of screen-relay, which may sign in another way in the next one. */
const VERSION = "0.2.0";
/** So many pages an engine shows the screen to. */
const MOST_PAGES = 4;
const PROGRAM = isWindows ? "relay-engine.exe" : "relay-engine";
/**
 * The engine's connection ends here, and the line to the page only begins. On Linux it would measure the one, take it for
 * the other, and wait after every few pictures. Behind a "proxy" it goes by what the page confirms, as on a Mac. Then it
 * would begin with 8 Mbit/s: a long line does not carry that at first, the pictures come late, and at 3 s it ends the
 * connection, as the encoder of a Mac does with the first scrolling after a rest. With less it is less sharp in the first
 * seconds in which things move, and may stay so on a computer that is slow to encode.
 */
const FOR_THE_LINE = [
  ...(process.platform === "linux" ? ["--behind-tls-proxy"] : []),
  ...(isWindows ? [] : ["--bitrate-start", "2500000"]),
];
/**
 * Left to itself the engine takes the encoder of a Mac for too slow on a large screen, also while that keeps up, and goes
 * on with x264. On a slow line that leaves grey blocks and scraps of the window before, which stay until something moves.
 * Where there is no such encoder it takes x264 all the same.
 */
const FOR_THE_ENCODER = process.platform === "darwin" ? ["--encoder", "videotoolbox"] : [];
/**
 * For small windows half the pictures are enough, in a fifth of the bits at most. That spares the battery of a phone. With
 * 4 Mbit/s the encoder leaves out most pictures of a large screen that scrolls.
 */
const FOR_SMALL = ["--fps", "30", "--bitrate-max", "8000000"];

/***/
export type LetGo = Landed & { settle: (areThere: boolean) => void };

/** So long the program waits for files that are dragged to leave the page. */
const SOON_MS = 30_000;

type Engine = { port: number; token: string };
type Page = {
  send: (message: Uint8Array) => void;
  closed: (taken: boolean) => void;
};
/**
 * `displays`: the program that knows them. `voice`: the one through which a page speaks into a Mac or into Windows. `hands`: how
 * agent-desktop is started, which takes pictures of windows. `windowVideo`: the one that records one of them. `files`: the one that drags files out of the screen and out
 * of a page, and `carries`: into apps on the screen too. `namesFolders`: those of a Mac name the folder where files that are
 * not here yet are to come, and elsewhere they get them from one of ours.
 */
type Programs = {
  displays?: string;
  windowVideo?: string;
  voice?: string;
  files?: string;
  carries?: boolean;
  namesFolders?: boolean;
  hands: string[];
  /** Shows the lock screen of a Windows, and whether it is locked. */
  unlock?: Pick<Unlock, "isOn" | "start" | "state" | "set"> & { isLocked?: () => boolean };
};

/** screen-relay closes a connection with this code when another one has taken the control. */
const TAKEN = 4001;

/**
 * The engine the person put into Veynode's folder, the one that came with Veynode (`own`: the folder it is in), or the
 * one `screen-relay install` has built, of the version Veynode can speak with. On Linux that one goes before ours: built
 * there, it can encode on the graphics card.
 */
export function findEngine(home: string, own?: string): string | undefined {
  const built = join(process.env.XDG_DATA_HOME || join(homedir(), ".local", "share"), "screen-relay", "engine");
  const versions = (existsSync(built) ? readdirSync(built) : [])
    .filter((version) => Bun.semver.satisfies(version, `~${VERSION}`))
    .sort(Bun.semver.order)
    .reverse();
  const ours = own === undefined ? [] : [own];
  const theirs = versions.map((version) => join(built, version));
  return [join(home, "screen-relay"), ...(process.platform === "linux" ? [...theirs, ...ours] : [...ours, ...theirs])]
    .map((folder) => join(folder, PROGRAM))
    .find((file) => existsSync(file));
}

/**
 * The screen of this computer, which screen-relay's engine records, encodes and controls. It listens on the loopback
 * address with a token of its own. What it says goes to the page as it is, and the other way.
 */
export class Desktop {
  readonly #home: string;
  readonly #find: () => string | undefined;
  readonly #holder: string[];
  readonly #sockets = new Set<WebSocket>();
  /** Those whose mouse and keys count. */
  readonly #hands = new Set<WebSocket>();
  /** Who took the control last, until it leaves. */
  #last: Watching | undefined;
  /** That one, while it is waited for: its stream has ended. */
  #away: { watching: Watching; timer: Timer } | undefined;
  /** Of those that control it. */
  readonly #controls = new Set<Watching>();
  /** How agent-desktop is started, where it can take pictures of windows. */
  readonly #looker: string[] | undefined;
  /** The program that knows the displays. */
  readonly #displays: string | undefined;
  /** The program that records one window. */
  readonly #windowVideo: string | undefined;
  /** Those that watch the agent of a session, each with the window that it was at then. */
  readonly #watchers = new Set<{ agent: string; window: string | undefined; end: () => void; leave: () => void }>();
  #looking: Timer | undefined;
  #switched = -STAY_MS;
  /** The window that the agent of a session is at, if what it does is all there. */
  agentsWindow: ((sessionId: string) => Promise<string | undefined>) | undefined;
  /** The program that drags files. */
  readonly #unlock: Programs["unlock"];
  /** Looks whether the screen was locked or unlocked, which takes another engine. */
  #lockLook: Timer | undefined;
  /** Stops an engine that was started for a Windows that has been locked or unlocked since. */
  #lookAtLock: (() => void) | undefined;
  readonly #files: string | undefined;
  readonly #carries: boolean;
  readonly #namesFolders: boolean;
  /** The mouse and the keys of those that control it. */
  readonly #handOf = new Map<Watching, Hand>();
  /** The files a page drags over the screen. `lands`: they are being let go, and its mouse would carry them away. */
  readonly #carried = new Map<Watching, { carry: Carry; lands: boolean }>();
  #out: DragOut | undefined;
  #soon: { out: DragOut; over: Timer } | undefined;
  /** The one the engine shows, where there are some to choose from. */
  #display: string | undefined;
  /** Those who want all of the screen, and not only a small window with it: from when they ask until they leave. */
  readonly #large = new Set<Watching>();
  /** The engine was started while there were only small windows. */
  #isForSmall = false;
  /** Since nobody wants all of the screen any more. */
  #alone: Timer | undefined;
  /** Those whose engine was ended for another one, with another display or more pictures. */
  readonly #turned = new WeakSet<WebSocket>();
  /** The last picture of the screen. */
  #picture: { at: number; taken: Promise<DesktopPicture> } | undefined;
  #engine: Promise<Engine> | undefined;
  /** Where the engine has no microphone of its own. */
  readonly voice: Voice | undefined;
  #process: { kill: () => void } | undefined;
  #idle: Timer | undefined;
  #isOver = false;
  /** When it went to another display after an agent, and when it looks again whether to. */
  #followed = -STAY_MS;
  #following: Timer | undefined;
  /** The display with the window that an agent uses, if one does. */
  agentsDisplay: (() => Promise<string | undefined>) | undefined;

  /** `holder`: the program with the permissions of macOS, which starts the engine. */
  constructor(home: string, find = () => findEngine(home), holder?: string, programs?: Programs) {
    this.#home = home;
    this.#find = find;
    this.#holder = holder === undefined ? [] : [holder];
    this.#displays = programs?.displays;
    this.#files = programs?.files;
    this.#unlock = programs?.unlock;
    this.#carries = programs?.carries === true;
    this.#namesFolders = programs?.namesFolders === true;
    this.#looker = programs?.hands;
    this.#windowVideo = programs?.windowVideo;
    if (programs?.voice !== undefined) this.voice = new Voice(programs.voice);
  }

  /** Whether somebody has taken over the screen from a page. */
  get isControlled(): boolean {
    return this.#hands.size > 0 || this.#away !== undefined;
  }

  /**
   * The window that the agent is at, as a video on a Mac and by pictures elsewhere, and the whole screen while it is at
   * none. It ends once that is another one.
   */
  #watchAgent(agent: string, page: Page, how: Parameters<Desktop["watch"]>[2]) {
    let inner: Watching | undefined;
    let left = false;
    const watching: Watching = {
      type: (message) => inner?.type(message),
      ack: () => {},
      resize: () => {},
      leave: () => {
        left = true;
        this.#watchers.delete(watcher);
        inner?.leave();
      },
    };
    const watcher = {
      agent,
      window: undefined as string | undefined,
      leave: () => watching.leave(),
      end: () => {
        watching.leave();
        page.closed(true);
      },
    };
    const open = async (): Promise<Omit<DesktopShown, "system">> => {
      const window = await this.#windowOf(agent);
      if (left) return {};
      watcher.window = window;
      this.#watchers.add(watcher);
      if (window !== undefined && this.#windowVideo) {
        // The program knows it by the system's number.
        const video = recordWindow([...this.#holder, this.#windowVideo, window.replace(/^\D+/, "")], page);
        inner = video.watching;
        if (await video.started) return { window };
        if (left) return {};
      }
      // Only a Mac records one. Where it cannot, as with a holder from before, the whole screen is shown.
      else if (window !== undefined && this.#looker) return { window, stills: true };
      const screen = this.watch(false, page, how);
      inner = screen.watching;
      return await screen.opened;
    };
    return { watching, opened: open() };
  }

  async #windowOf(agent: string): Promise<string | undefined> {
    return await this.agentsWindow?.(agent).catch(() => undefined);
  }

  /** Those who watch an agent that is at another window now open anew. */
  #followWindows(): void {
    if (this.#looking || this.#watchers.size === 0) return;
    const wait = Math.max(this.#switched + STAY_MS - performance.now(), 0);
    this.#looking = setTimeout(() => {
      this.#looking = undefined;
      for (const watcher of this.#watchers)
        void this.#windowOf(watcher.agent).then((window) => {
          if (window === watcher.window || !this.#watchers.has(watcher)) return;
          this.#switched = performance.now();
          watcher.end();
        });
    }, wait);
  }

  /** The agent may be at another window or on another display now: those who only watch go there with it. */
  follow(): void {
    this.#followWindows();
    if (this.#following || !this.#isFree || this.#sockets.size === 0) return;
    const wait = Math.max(this.#followed + STAY_MS - performance.now(), 0);
    this.#following = setTimeout(async () => {
      const display = await this.#whereAgentIs();
      this.#following = undefined;
      if (display === undefined || display === this.#display || !this.#isFree || this.#sockets.size === 0) return;
      const displays = await listDisplays(this.#displays);
      if (!displays.some(({ id }) => id === display) || !this.#isFree || !this.#engine) return;
      this.#followed = performance.now();
      this.#turnTo(display);
    }, wait);
  }

  /** Puts this into the clipboard, or gives the text that is there. Only for who controls the screen. */
  async clipboard(watching: Watching, text?: string): Promise<string> {
    if (!this.#engine || !this.#controls.has(watching)) throw new Error("Another page has the control");
    const { port, token } = await this.#engine;
    const answer = await fetch(`http://127.0.0.1:${port}/clipboard`, {
      headers: { authorization: `Bearer ${token}` },
      ...(text === undefined ? {} : { method: "POST", body: text }),
    });
    if (!answer.ok) throw new Error("The clipboard of that computer cannot be used");
    return text ?? ((await answer.json()) as { text: string }).text;
  }

  /**
   * Has these files follow the page's pointer on the screen, as if they were dragged there. Only for who controls it. It
   * answers whether they do.
   */
  async carry(watching: Watching, files: Carried, at: Point): Promise<boolean> {
    if (!this.#carries) throw new Error("Files cannot be dragged into the apps of that computer");
    const { program, hand } = this.#drags(watching);
    if (this.#carried.size > 0) throw new Error("Other files are being dragged there");
    const waits = "names" in files ? this.#waiting() : undefined;
    const carry = new Carry(program, hand, files, at, waits?.folder);
    void carry.exited.then(() => waits?.leave());
    this.#carried.set(watching, { carry, lands: false });
    const isLifted = await carry.lifted;
    // It may only be late, and would go on under the pointer with nobody to end it.
    if (!isLifted) this.#endCarry(watching);
    return isLifted;
  }

  /** Lets them go there, or gives them up. `settle` is for files with a `folder` to come to, once they are there or not. */
  async letGo(watching: Watching, at: Point | undefined): Promise<LetGo> {
    const carried = this.#carried.get(watching);
    if (!carried) return { took: false, settle: () => {} };
    carried.lands = true;
    try {
      return { ...(await carried.carry.letGo(at)), settle: (areThere) => carried.carry.settle(areThere) };
    } finally {
      this.#carried.delete(watching);
    }
  }

  /** Whether the person at this computer can drag files out of a page. */
  get dragsOut(): boolean {
    return this.#files !== undefined;
  }

  /** They drag some in a page, and may leave it with them. */
  dragSoon(): void {
    if (this.#files === undefined || this.#soon) return;
    const out = this.#dragOut(this.#files);
    const end = () => {
      out.end();
      this.#soon = undefined;
    };
    this.#soon = { out, over: setTimeout(end, SOON_MS) };
  }

  /** Drags on what they drag out of one, and answers when it is let go. They have one mouse, so there is one of these. */
  async dragOut(files: Carried): Promise<LetGo & { lifted: boolean }> {
    if (this.#files === undefined) throw new Error("Files cannot be dragged out of Veynode on this computer");
    this.#out?.end();
    const out = this.#soon?.out ?? this.#dragOut(this.#files);
    clearTimeout(this.#soon?.over);
    this.#soon = undefined;
    this.#out = out;
    try {
      const lifted = await out.lift(files);
      const landed = lifted ? await out.landed() : { took: false };
      return { ...landed, lifted, settle: (areThere) => out.settle(areThere) };
    } finally {
      if (this.#out === out) this.#out = undefined;
    }
  }

  #dragOut(program: string): DragOut {
    const waits = this.#waiting();
    const out = new DragOut(program, waits?.folder);
    void out.exited.then(() => waits?.leave());
    return out;
  }

  /** On a Mac an app names the folder where files are to come. Elsewhere it gets them from one of ours. */
  #waiting(): WaitingRoom | undefined {
    return this.#namesFolders ? undefined : new WaitingRoom(join(this.#home, "dragged"));
  }

  dragBack(isBack: boolean): void {
    this.#out?.isBack(isBack);
  }

  /** The files that this page drags on the screen, which are not dragged there any more then. */
  async take(watching: Watching, at: Point): Promise<DesktopHeld> {
    const { program, hand } = this.#drags(watching);
    return await takeFiles(program, hand, at, process.platform !== "darwin");
  }

  /** While files are dragged for a page its mouse only moves them, and not before they are held or while they are let go. */
  #mayPass(watching: Watching, message: Uint8Array): boolean {
    const carried = this.#carried.get(watching);
    const does = carried && pointingOf(message);
    // The app under them may ask something first, which is for that mouse to answer.
    if (does === undefined || carried!.carry.isDropped) return true;
    if (does === "presses" || !carried!.carry.isLifted || carried!.lands) return false;
    carried!.carry.moved(message);
    return true;
  }

  /** Before the engine lets go of the button by itself, which would drop them. */
  #endCarry(watching: Watching): void {
    this.#carried.get(watching)?.carry.end();
    this.#carried.delete(watching);
  }

  #drags(watching: Watching): { program: string; hand: Hand } {
    const hand = this.#handOf.get(watching);
    if (!hand || !this.#controls.has(watching)) throw new Error("Another page has the control");
    if (this.#files === undefined) throw new Error("Files cannot be dragged on that computer");
    return { program: this.#files, hand };
  }

  /** That of the engine, which begins to listen a little before this says so. */
  async ports(): Promise<number[]> {
    const engine = await this.#engine?.catch(() => undefined);
    return engine ? [engine.port] : [];
  }

  /** The windows on the screen, for a picture of one. */
  windows(): Promise<DesktopWindow[]> {
    return listWindows(this.#eyes());
  }

  capture(window: string): Promise<DesktopPicture> {
    return pictureOfWindow(this.#eyes(), window);
  }

  /** The main display, small: for a page that only says which computers there are. */
  async picture(): Promise<DesktopPicture> {
    const now = Date.now();
    if (!this.#picture || now - this.#picture.at > SAME_MS)
      this.#picture = { at: now, taken: pictureOfScreen(this.#eyes(), PICTURE) };
    return this.#picture.taken;
  }

  /**
   * `opened` fails when there is nothing to see. `sound`: the form in which it comes, if it is to come. `after`: what the
   * same page had before, which has ended. Then it does not take the control from another one, and neither does one to
   * which the control `comesBack` without the person asking for it. That without the control is a small window over the
   * talk: alone it gets fewer pictures, and the next stream once somebody wants all of the screen, or has long left.
   */
  watch(
    control: boolean,
    page: Page,
    how: {
      sound?: "opus" | "pcm" | undefined;
      display?: string | undefined;
      after?: Watching | undefined;
      comesBack?: boolean | undefined;
      /** The session whose agent the page only watches. */
      agent?: string | undefined;
    } = {},
  ): { watching: Watching; opened: Promise<Omit<DesktopShown, "system">> } {
    if (how.agent !== undefined && !control) return this.#watchAgent(how.agent, page, { ...how, agent: undefined });
    const { sound, display, after, comesBack = false } = how;
    const isTooLate = control && (after !== undefined || comesBack) && this.#last !== undefined && this.#last !== after;
    const isLarge = control || !comesBack;
    let socket: WebSocket | undefined;
    let left = false;
    const open = async (): Promise<Omit<DesktopShown, "system">> => {
      if (isTooLate) {
        page.closed(true);
        throw new Error("Another page has the control");
      }
      const displays = await listDisplays(this.#displays);
      if (left) return { displays, display: this.#display };
      const [main] = displays;
      const agents = !control && displays.length > 1 && this.#isFree ? await this.#whereAgentIs() : undefined;
      if (left) return { displays, display: this.#display };
      const wanted = displays.find(({ id }) => id === (agents ?? display))?.id;
      // A page may ask right after an unlock, when the engine of before is gone and nobody has looked yet.
      this.#lookAtLock?.();
      // Who only watches sees what is shown or where the agent is, and does not change it for the one that controls it.
      const chooses = control || (agents !== undefined && this.#isFree);
      if (!this.#engine) this.#display = wanted ?? main?.id;
      else if (chooses && wanted !== undefined && wanted !== this.#display) this.#turnTo(wanted);
      else if (isLarge && this.#isForSmall) this.#turnTo(this.#display);
      if (!this.#engine) this.#isForSmall = this.#large.size === 0;
      clearTimeout(this.#idle);
      // Started a moment later: one that fails at once clears `#engine` before it is set, and would be kept for good.
      const awake = process.platform === "darwin" ? wakeDisplay() : Promise.resolve();
      const engine = (this.#engine ??= awake.then(() => this.#start()));
      const { port, token } = await engine.catch((error) => {
        // Ended for somebody else before it was there: a small window takes what they get.
        if (isLarge || !this.#engine) throw error;
        return this.#engine;
      });
      const shown = {
        displays,
        display: this.#display,
        windows: this.#looker !== undefined,
        files: this.#carries && this.#files !== undefined,
        takes: this.#files !== undefined,
      };
      if (left) {
        this.#rest();
        return shown;
      }
      const flags = [
        ...(control ? ["take=1", "clipboard=1"] : ["view=1"]),
        ...(sound ? [`audio=${sound === "pcm" ? "pcm" : 1}`] : []),
      ];
      const one = new WebSocket(`ws://127.0.0.1:${port}/stream?${flags.join("&")}`, ["nsl1", `bearer.${token}`]);
      one.binaryType = "arraybuffer";
      socket = one;
      this.#sockets.add(one);
      // The end of the engine before may have started it meanwhile.
      clearTimeout(this.#idle);
      let generation: number | undefined;
      await new Promise<void>((resolve, reject) => {
        let shown = false;
        one.onopen = () => {
          shown = true;
          if (control) {
            this.#hands.add(one);
            this.#handOf.set(watching, { generation: () => generation, send: (message) => one.send(message) });
            this.#endWait();
          }
          resolve();
        };
        one.onmessage = ({ data }) => {
          if (!(data instanceof ArrayBuffer)) return;
          const message = new Uint8Array(data);
          generation = generationIn(message) ?? generation;
          page.send(message);
        };
        one.onclose = ({ code }) => {
          this.#sockets.delete(one);
          this.#hands.delete(one);
          this.#handOf.delete(watching);
          this.#endCarry(watching);
          const isTaken = code === TAKEN || this.#turned.has(one);
          if (shown && !isTaken && this.#last === watching)
            this.#away = { watching, timer: setTimeout(() => this.#endWait(), AWAY_MS) };
          else this.#controls.delete(watching);
          this.#rest();
          const isFull = this.#sockets.size >= MOST_PAGES;
          reject(new Error(`The screen cannot be shown${isFull ? ": too many pages show it already" : ""}`));
          // One that never opened has its error as the answer.
          if (shown && !left) page.closed(isTaken);
        };
      });
      return shown;
    };
    const pass = (message: Uint8Array<ArrayBuffer>) =>
      void (socket?.readyState === WebSocket.OPEN && socket.send(message));
    const speech = new Speech((message) => {
      if (!this.voice) pass(message);
      // The engine lets nobody speak who only watches, and here that is ours to see to.
      else if (socket && this.#hands.has(socket)) this.voice.say(pcmOf(message));
    });
    const watching: Watching = {
      type: (message) => {
        const own = new Uint8Array(message);
        if (isSpeech(own)) speech.add(own);
        else if (this.#mayPass(watching, own)) pass(own);
      },
      // A page says by itself which pictures it has drawn, and the screen keeps its size.
      ack: () => {},
      resize: () => {},
      leave: () => {
        left = true;
        this.#endCarry(watching);
        speech.end();
        if (this.#large.delete(watching) && this.#large.size === 0)
          this.#alone = setTimeout(() => {
            if (this.#engine && !this.#isForSmall && this.#sockets.size > 0) this.#turnTo(this.#display);
          }, ALONE_MS);
        this.#controls.delete(watching);
        if (this.#last === watching) {
          // One that went before it had the control has not taken it from the one that has it, or is waited for.
          this.#last = [...this.#controls].at(-1);
          if (!this.#last) this.#endWait();
        }
        socket?.close();
      },
    };
    if (isLarge) {
      this.#large.add(watching);
      clearTimeout(this.#alone);
    }
    if (control && !isTooLate) {
      this.#last = watching;
      this.#controls.add(watching);
    }
    return { opened: open(), watching };
  }

  stop(): void {
    // A page may have asked just before, and its displays are still being listed.
    this.#isOver = true;
    this.voice?.end();
    clearTimeout(this.#following);
    clearTimeout(this.#looking);
    for (const watcher of this.#watchers) watcher.leave();
    clearTimeout(this.#alone);
    this.#stopEngine();
  }

  /** Nobody controls it, or is about to. */
  get #isFree(): boolean {
    return this.#controls.size === 0 && !this.isControlled;
  }

  async #whereAgentIs(): Promise<string | undefined> {
    return await this.agentsDisplay?.().catch(() => undefined);
  }

  /**
   * Ends the engine, which shows one display only, and so many pictures. The pages ask for the next stream, and that one
   * shows this.
   */
  #turnTo(display: string | undefined): void {
    for (const other of this.#sockets) this.#turned.add(other);
    this.#stopEngine();
    this.#display = display;
  }

  #eyes(): string[] {
    if (!this.#looker) throw new Error("The computer cannot show its windows one by one");
    return this.#looker;
  }

  /** It has come back, or somebody else has the control now, or nobody. */
  #endWait(): void {
    if (!this.#away) return;
    const { watching, timer } = this.#away;
    clearTimeout(timer);
    this.#away = undefined;
    this.#controls.delete(watching);
  }

  #stopEngine(): void {
    clearTimeout(this.#idle);
    this.#forgetLock();
    this.#engine = undefined;
    this.#process?.kill();
    this.#process = undefined;
  }

  #rest(): void {
    clearTimeout(this.#idle);
    if (this.#sockets.size === 0) this.#idle = setTimeout(() => this.#stopEngine(), IDLE_MS);
  }

  #engineEnded(ended: { kill: () => void }): void {
    if (this.#process !== ended) return;
    this.#forgetLock();
    this.#process = undefined;
    this.#engine = undefined;
  }

  /** A Windows that is locked or unlocked takes the other engine. The pages ask anew when their stream has ended. */
  #watchLock(isLockedNow: () => boolean, was: boolean): void {
    this.#lookAtLock = () => {
      if (isLockedNow() !== was) this.#stopEngine();
    };
    this.#lockLook = setInterval(this.#lookAtLock, LOCK_LOOK_MS);
  }

  #forgetLock(): void {
    clearInterval(this.#lockLook);
    this.#lookAtLock = undefined;
  }

  /** Whether a locked Windows can be unlocked from here, which `on` sets up or takes away. */
  async unlocking(on?: boolean): Promise<{ isOn: boolean; isStale: boolean } | null> {
    if (on !== undefined && this.#unlock) {
      await this.#unlock.set(on);
      // The next one starts as it is set up now.
      this.#stopEngine();
    }
    return this.#unlock?.state() ?? null;
  }

  async #start(): Promise<Engine> {
    let said = "";
    let child: { kill: () => void } | undefined;
    try {
      if (this.#isOver) throw new Error("Veynode ends there");
      // The engine would show the black screen behind the few apps that still use X11 there.
      if (process.platform === "linux" && process.env.WAYLAND_DISPLAY)
        throw new Error("Remote desktop does not work under Wayland. Sign in there with a session that uses X11");
      const program = this.#find();
      if (!program)
        throw new Error(
          `Remote desktop needs screen-relay. Run there: npm install -g screen-relay@${VERSION} && screen-relay install`,
        );
      const token = crypto.randomUUID().replaceAll("-", "") + crypto.randomUUID().replaceAll("-", "");
      this.#forgetLock();
      const isLockedNow = this.#unlock?.isOn ? (this.#unlock.isLocked ?? isLocked) : undefined;
      const wasLocked = isLockedNow?.() === true;
      if (wasLocked) {
        const held = this.#unlock!.start(token, this.#isForSmall, this.#display);
        child = held;
        this.#process = held;
        void held.exited.then(() => this.#engineEnded(held));
        const port = await held.port;
        this.#watchLock(isLockedNow!, wasLocked);
        return { port, token };
      }
      const folder = join(this.#home, "desktop");
      mkdirSync(folder, { recursive: true, mode: 0o700 });
      const tokenFile = join(folder, "token");
      const pidFile = join(folder, "pid");
      // The engine takes no token that others could read. Before all else, as what was left there may be closed to us.
      keepPrivate(folder);
      endLeft(tokenFile, pidFile);
      for (const file of [tokenFile, pidFile]) onceFreeSync(() => rmSync(file, { force: true }));
      writeFileSync(tokenFile, `${token}\n`, { mode: 0o600 });
      // It does not start without a page of its own, which nobody opens here.
      for (const name of ["index.html", "viewer.js"]) writeFileSync(join(folder, name), "");
      const port = freePort();
      // On Windows it does not read each letter there may be in the name of a person's folder: it gets none to read.
      const at = (path: string) => (isWindows ? relative(folder, path) || "." : path);
      const started = Bun.spawn(
        [
          ...[...this.#holder, program, "--bind", "127.0.0.1", "--port", String(port), "--token-file", at(tokenFile)],
          ...["--viewer-dir", at(folder), "--audio-attached", ...FOR_THE_LINE, ...FOR_THE_ENCODER],
          ...(this.#isForSmall ? FOR_SMALL : []),
          ...(this.#display === undefined ? [] : ["--output", this.#display]),
        ],
        {
          ...(isWindows && { cwd: folder }),
          stdin: "ignore",
          stdout: "ignore",
          stderr: "pipe",
          windowsHide: true,
          onExit: (ended) => this.#engineEnded(ended),
        },
      );
      child = started;
      if (isWindows) writeFileSync(pidFile, String(started.pid));
      this.#process = started;
      if (process.platform === "darwin") holdDisplay(started.pid);
      const decoder = new TextDecoder();
      let isSoft = false;
      const hear = (bytes: Uint8Array) => {
        said = (said + decoder.decode(bytes)).slice(-1000);
        // Pictures look worse from then on, and nothing else says why.
        const why = /.*(?:switching to x264|encoder unavailable|failed probe).*/.exec(said)?.[0];
        if (process.platform !== "darwin" || isSoft || why === undefined) return;
        isSoft = true;
        console.error(`Remote desktop: ${why}`);
      };
      void started.stderr.pipeTo(new WritableStream({ write: hear })).catch(() => {});
      const late = Date.now() + START_MS;
      while (!(await answers(port))) {
        const hasEnded = started.exitCode !== null || started.signalCode !== null;
        if (hasEnded || Date.now() > late) throw new Error("The screen cannot be recorded");
        await Bun.sleep(50);
      }
      if (isLockedNow) this.#watchLock(isLockedNow, wasLocked);
      return { port, token };
    } catch (error) {
      // Then the engine there is now is not this one, and goes on.
      if (child && this.#engine && this.#process !== child)
        throw new Error("Another page has chosen another display", { cause: error });
      this.#stopEngine();
      // The first line says what is missing, such as a permission, and the last one only that it gave up.
      const why = said.trim().split("\n")[0];
      throw why ? new Error(why, { cause: error }) : error;
    }
  }
}

/**
 * A node that was killed could not end its engine. The file with the token, which is only ours, tells which that is. On
 * Windows its number does: another program may have that by now, but no other engine.
 */
function endLeft(tokenFile: string, pidFile: string): void {
  if (isWindows) {
    if (!existsSync(pidFile)) return;
    const which = [`PID eq ${readFileSync(pidFile, "utf8")}`, `IMAGENAME eq ${PROGRAM}`];
    Bun.spawnSync([ofWindows("taskkill.exe"), "/F", ...which.flatMap((one) => ["/FI", one])], {
      stdio: ["ignore", "ignore", "ignore"],
      windowsHide: true,
    });
    return;
  }
  if (!Bun.which("pkill")) return;
  Bun.spawnSync(["pkill", "-f", "--", `--token-file ${tokenFile.replace(/[^\w/]/g, "\\$&")}`]);
}

export function freePort(): number {
  const server = Bun.listen({ hostname: "127.0.0.1", port: 0, socket: { data() {} } });
  const { port } = server;
  server.stop(true);
  return port;
}

const answers = (port: number) =>
  Bun.connect({ hostname: "127.0.0.1", port, socket: { data() {} } }).then(
    (socket) => {
      socket.end();
      return true;
    },
    () => false,
  );
