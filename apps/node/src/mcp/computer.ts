import type { ComputerPermission, ComputerUse, ComputerUseStatus } from "@veynode/protocol";

import type { Desk, Taken } from "../bench/desk";
import { addressIn, type AskDesktop, isInside, type Kept, Limits, type Window } from "./computer-limits";
import { type Envelope, type Pointer, Seat, type Seen } from "./computer-seat";
import { Allowances } from "./allowances";
import { openBehind } from "./open-behind";
import { permit, PERMISSION_NAMES, systemNeed, type SystemSettings } from "./permit";
import { type Ask, Consent, type Need } from "./consent";

/** What the person lets an agent do. `get` passes once they allow it. */
export type Granted = { get: (need: Need) => Promise<void>; has: (id: string) => boolean };

type User = {
  sessionId: string;
  pointer: Pointer;
};
/**
 * The session of this computer whose agent uses it, or another one. `isBypassed`: whether the person lets it do all
 * without a question now. `isAuto`: whether it decides by itself what it asks about.
 */
export type OwnUser = User & { ask: Ask; isBypassed?: () => boolean; isAuto?: () => boolean };
/**
 * One on another computer, where the person is asked, and where it waits. `at`: what this one is called there. `held`: why
 * it may use no screen now, for something there. `onHeld`: something keeps this one from it, there or here. `onAct`: from
 * now on something may have been done.
 */
type FarUser = User & {
  at: string;
  granted: Granted;
  held: string | undefined;
  onHeld: (why: string) => void;
  onAct: () => void;
};
export type ComputerUser = OwnUser | FarUser;

/** Undefined: it is on this one. */
export const placeOf = (user: ComputerUser): string | undefined => ("at" in user ? user.at : undefined);

/**
 * `acts`: it does more than look. `sees`: the window it looks at, where its pointer goes. `real`: with the person's own
 * mouse. `needs`: what the person allows by itself. `many`: several things one after the other, which end between two of
 * them once the person has something to decide or takes the screen.
 */
export type Act = {
  command: string;
  args: Record<string, unknown>;
  acts?: boolean;
  sees?: Seen;
  real?: boolean;
  needs?: Need | undefined;
  many?: boolean;
  /** Its window has to be in front, and the person gets back what they had there. */
  inFront?: boolean;
  /** The window that is to get the keys. Without it: the one with the refs of the same `batch`. */
  keysTo?: string | undefined;
  /** The agent is told the titles of the windows it answers. */
  titled?: boolean;
  /** How long it may take. */
  ms?: number;
};

type Options = {
  /** The program agent-desktop. Undefined where there is none. */
  program: string | undefined;
  /** The program with the permissions of macOS, which starts it. */
  holder?: string | undefined;
  /** Where the person permits it on a Mac. Without it the agent tells them the way. */
  system?: SystemSettings | undefined;
  isOn: () => boolean;
  /** What is not for agents, whatever else they may do. */
  kept: Kept;
  /** Why no agent may do anything on the screen now, in words for it. `acts`: it wants to do more than look. */
  held: (acts: boolean) => string | undefined;
  onChange: (using: ComputerUse | null) => void;
  /** An agent does something in a window, or looks at it: `display` may be another one now. */
  onPlace?: () => void;
  /** What the person allows that session here is another now. */
  onAllowed?: (sessionId: string) => void;
  /** How long an agent waits for the screen before it is told why it cannot have it. */
  patience?: number;
  /** For how many ms the person has touched neither mouse nor keys of this computer. */
  rested?: (() => number) | undefined;
  /** What the person has in front, where a window has to be there for a moment. */
  desk?: Desk | undefined;
};

export const PATIENCE_MS = 20_000;
export const LOOK_MS = 200;
const ACT_MS = 50_000;
/** Who has done nothing for this long is not at it any more. */
const RESTED_MS = 3_000;
const BUSY =
  "The person is typing, and the browser would come to the front for a moment. Nothing was done. Do the same again: it " +
  "waits until they rest. open_page with `yours` does not disturb them";
const MOUSE_BUSY =
  "The person is using the mouse or the keyboard, and this needs both for a moment. Nothing was done. Do the same again: " +
  "it waits until they rest";
const NOT_IN_FRONT =
  "The window did not come to the front, so the mouse was not used and nothing was done. It may be on another desktop of " +
  "the person's, or something in front does not give way. Do it in the background with computer_click, or ask the person " +
  "to bring the window to the front";
/** How long a window has to come to the front, each time one asks. */
const FRONT_MS = 700;
/** What the mouse rests on is shown so long, or until the agent does the next thing, or the person touches anything. */
const RESTS_MS = 15_000;
/** How soon the person is noticed then: what they type goes into that window until they are. */
const TOUCH_MS = 50;
const THEIRS =
  "The person is using that window now. Nothing was done. Do the same again: it waits until they leave it alone. Look at " +
  "the window before, for they may have changed it";
/** How long it waits for the person to answer a question of the system about one app. */
const APP_MS = 20_000;
/** Whether something is over the window of a pointer is looked at so often, until the pointer has faded by itself. */
const COVERED_MS = 1_000;
/** A busy computer takes long to say it, and nobody waits for that but the watch itself. */
const WATCH_MS = 3_000;
const FADED_MS = 7_000;
/** The person waits for the screen so long at most until it is known which display is the right one. */
const DISPLAY_MS = 2_000;
/** What agent-desktop keeps for Veynode has this name. */
const SESSION = "veynode";
/** Each has programs of its own, and in agent-desktop they wait for each other. */
const MOST_AT_ONCE = 4;
const MOST_KNOWN = 1000;

/** Without this nothing is done, whatever else is allowed. */
export const USE = "use";
const useOf = (at = "this computer"): Need => ({
  id: USE,
  title: `Use ${at}`,
  text: `The agent wants to see the apps on ${at}, click in them and type. That holds for every app but Veynode, in this chat, until you press Stop.`,
  once: false,
  bypassed: true,
  auto: true,
});
export const STOPPED = "The person stopped this";
/** An agent that has waited for the screen long enough hears this. */
export const heldBy = (why: string) => `${why}. Nothing was done. Tell the person, or wait and try again`;

/**
 * The apps of this computer for the agents, by way of agent-desktop, which finds what is in a window as a screen reader
 * does and works in the background. Here is who may: only with the person's word, one session at a time in each app, and
 * not while the person has something to decide or has the screen themselves. Then nobody looks either: they may type a password.
 */
export class Computer {
  readonly #options: Options;
  readonly #seats: Seat[] = [];
  /**
   * Those at work, by session. `apps`: where they did something, in small letters, theirs until their turn ends. `at`:
   * where they did something or looked last. `cover`: whether something is over that window, as long as it is watched.
   */
  readonly #using = new Map<
    string,
    { seat: Seat; apps: Set<string>; at?: Seen; watch?: Timer; cover?: Cover; lent?: Lent }
  >();
  /** Where a session was last, for its refs are there. */
  readonly #before = new Map<string, Seat>();
  readonly #limits = new Map<Seat, Limits>();
  /** Where a window or a snapshot is, by its id. A snapshot of a menu is of no window: that is "". */
  readonly #placeOf = new Map<string, { app: string; window_id: string | undefined }>();
  /** Ends what a session does, also what has outlived its turn. */
  readonly #stops = new Map<string, AbortController>();
  /** By session. */
  readonly #consents = new Map<string, Consent>();
  #isPermitted = false;
  /** It was not permitted when the system was asked last. */
  #lacked = false;
  /** Those where the person is asked for what the system does not permit, or is about to permit it. */
  readonly #permits = new Map<string, AbortController>();
  /** The session that could not, and what it needs. The person is shown the way until it is there. */
  #blocked: { sessionId: string; missing: ComputerPermission[] } | undefined;

  constructor(options: Options) {
    this.#options = options;
  }

  /** Whether there is anything for this on this kind of computer. */
  get isThere(): boolean {
    return this.#options.program !== undefined;
  }

  /** Whether agents may use it. */
  get isOffered(): boolean {
    return this.isThere && this.#options.isOn();
  }

  get using(): ComputerUse | null {
    const [sessionId, ...others] = this.#using.keys();
    if (sessionId === undefined) return this.#blocked ?? null;
    return { sessionId, ...(others.length > 0 && { others }) };
  }

  /**
   * The display with the window that the agent is at, as the system numbers it. Of several agents it is the one that
   * began first, or the picture would go to and fro between them.
   */
  async display(): Promise<string | undefined> {
    const one = [...this.#using.values()].find(({ at }) => at !== undefined);
    if (!one?.at) return undefined;
    const { seat, at } = one;
    const signal = AbortSignal.timeout(DISPLAY_MS);
    return await seat.during(async () => {
      const ask = this.#asker(seat, signal);
      const [windows, displays] = await Promise.all([ask("list_windows", {}), ask("list_displays", {})]);
      return displayOf(at, windows as Placed[], displays as Display[]);
    });
  }

  /**
   * The window that the agent of that session is at, while that one shows all it does. Undefined: it is nowhere, or what it
   * does is to be seen on the whole screen.
   */
  async windowOfAgent(sessionId: string): Promise<string | undefined> {
    const one = this.#using.get(sessionId);
    if (!one?.at || one.at.wide) return undefined;
    const { seat, at } = one;
    if (at.window_id !== undefined) return at.window_id;
    const signal = AbortSignal.timeout(DISPLAY_MS);
    return await seat.during(async () => {
      const windows = (await this.#asker(seat, signal)("list_windows", {})) as Placed[];
      return windowAt(at, windows.filter(isShown))?.id;
    });
  }

  /** The program with the permissions is another one now: they are asked about anew, and what runs is started again. */
  forget(): void {
    this.#isPermitted = false;
    this.#lacked = true;
  }

  async status(): Promise<Omit<ComputerUseStatus, "program">> {
    if (!this.isThere) return { available: false, missing: [] };
    const missing = await this.#missing();
    if (missing.length === 0 && this.#lacked) this.#permitted();
    return { available: true, missing };
  }

  /** Does it once the person and the system let it, and answers what agent-desktop did. */
  async run(user: ComputerUser, act: Act): Promise<unknown> {
    const { command, args, acts = false, sees, real, titled, inFront = false } = act;
    const keysTo = act.keysTo ?? this.#windowOfRefs(args);
    return await this.#let(user, { ...act, at: this.#placeIn(args) }, this.#appsOf(args), async (signal, seat) => {
      const ask = this.#asker(seat, signal);
      const limits = this.#limits.get(seat)!;
      const check = async (inside: Record<string, unknown>) => {
        const places = await this.#placesOf(ask, limits, inside);
        if (acts) places.push(...(await this.#keysOf(ask, limits, { command, args: inside }, keysTo)));
        const each = new Map(places.map((place) => [`${place.app} ${place.window_id}`, place]));
        for (const place of each.values()) await limits.check(ask, place, acts);
        signal.throwIfAborted();
      };
      const isKept = isInside(command) && limits.isAny(acts);
      const call = async (args: Record<string, unknown>) => {
        if (isKept) await check(args);
        const does = () => this.#do(placeOf(user), signal, () => seat.call(command, args, signal, real));
        return inFront
          ? await this.#inFront(user.sessionId, seat, this.#placeIn(args), command, signal, does)
          : await does();
      };
      const isBrowser = (app: string) => limits.isBrowser(ask, app);
      this.#goTo(user.sessionId, this.#placeIn(args));
      let said = command === "batch" ? await this.#inSteps(args, call, isBrowser, signal) : await call(args);
      this.#learn(args, said);
      const { window } = (said ?? {}) as Snapshot;
      const place = this.#placeIn(args);
      this.#goTo(user.sessionId, place?.wide || window?.id === undefined ? place : { window_id: window.id });
      if (titled) said = await limits.withoutTitles(ask, said as Window[]);
      // The page may have become another one meanwhile.
      if (isKept && !acts) await check(args);
      if (sees && this.#using.get(user.sessionId)?.seat === seat && !(await this.#isCovered(seat, sees)))
        seat.pointAt(user.pointer, sees);
      return said;
    });
  }

  /** Lets it do something in an app by another way, by the same rules. `signal` ends it. */
  async let<T>(
    user: ComputerUser,
    { app, needs, ms }: { app: string; needs?: Need; ms: number },
    how: (signal: AbortSignal, checkPages: (urls: string[]) => void, isBrowser: () => Promise<boolean>) => Promise<T>,
  ): Promise<T> {
    return await this.#let(user, { acts: true, many: true, needs, ms, at: { app } }, [app], async (signal, seat) => {
      const limits = this.#limits.get(seat)!;
      const ask = this.#asker(seat, signal);
      await limits.checkApp(ask, app);
      this.#goTo(user.sessionId, { app });
      return await how(
        signal,
        (urls) => limits.checkPages(urls),
        () => limits.isBrowser(ask, app),
      );
    });
  }

  /**
   * Opens an address as a tab of a browser: in the background no keys are sure to get there. The browser comes to the
   * front for a moment, so not while the person types.
   */
  async openPage(user: ComputerUser, app: string, address: string): Promise<void> {
    const url = addressIn(address)?.href;
    if (url === undefined) throw new Error("This is not the address of a web page");
    await this.let(user, { app, ms: ACT_MS }, async (signal, checkPages, isBrowser) => {
      if (!(await isBrowser())) throw new Error(`${app} is not known as a browser`);
      checkPages([url]);
      if (process.platform !== "darwin")
        throw new Error("Only a Mac can do this. Open it with the browser's own command");
      await this.#untilRested(signal, BUSY);
      await openBehind(app, url, signal);
    });
  }

  async #untilRested(signal: AbortSignal, busy: string): Promise<void> {
    const { rested = () => Infinity, patience = PATIENCE_MS } = this.#options;
    for (const until = Date.now() + patience; rested() < RESTED_MS; await Bun.sleep(LOOK_MS)) {
      if (Date.now() >= until) throw new Error(busy);
      signal.throwIfAborted();
    }
  }

  /**
   * Does something with the real mouse in a window, which has to be in front for that, once the person rests. They get
   * back what they had in front, and their pointer where it was: at once, but for what the mouse only rests on, and
   * then as soon as they touch anything.
   */
  async #inFront<T>(
    sessionId: string,
    seat: Seat,
    at: Seen | undefined,
    command: string,
    signal: AbortSignal,
    does: () => Promise<T>,
  ): Promise<T> {
    // They have come back since: it is theirs again.
    if (this.#using.get(sessionId)?.lent?.isTouched()) await this.#giveBack(sessionId);
    const lent = this.#using.get(sessionId)?.lent;
    // It is still the agent's from the last time.
    if (!lent) await this.#untilRested(signal, MOUSE_BUSY);
    clearTimeout(lent?.timer);
    const taken = lent?.taken ?? (await this.#options.desk?.take());
    try {
      await this.#bring(seat, at, signal);
      return await does();
    } finally {
      const using = this.#using.get(sessionId);
      if (using) delete using.lent;
      if (taken && using && command === "hover" && !signal.aborted) {
        await taken.isLeft();
        using.lent = this.#lend(sessionId, taken);
      } else await taken?.giveBack();
    }
  }

  #lend(sessionId: string, taken: Taken): Lent {
    const since = Date.now();
    // Only what came after the mouse was there: what the agent did with it may count as input too.
    const isTouched = () => (this.#options.rested?.() ?? Infinity) < Date.now() - since - TOUCH_MS;
    const timer = setInterval(() => {
      if (isTouched() || Date.now() - since >= RESTS_MS) void this.#giveBack(sessionId);
    }, TOUCH_MS);
    timer.unref();
    return { taken, timer, isTouched };
  }

  /** The person has their desktop again, unless they have gone on with something else by themselves. */
  async #giveBack(sessionId: string): Promise<void> {
    const using = this.#using.get(sessionId);
    const lent = using?.lent;
    if (!using || !lent) return;
    delete using.lent;
    clearTimeout(lent.timer);
    if (await lent.taken.isLeft()) await lent.taken.giveBack();
  }

  /** Nothing is sent before the window is seen to be in front: a click would go into another one. */
  async #bring(seat: Seat, at: Seen | undefined, signal: AbortSignal): Promise<void> {
    const ask = this.#asker(seat, signal);
    const find = async () => (at === undefined ? undefined : windowAt(at, (await ask("list_windows", {})) as Placed[]));
    const window = await find();
    if (!window) return;
    for (let n = 0; ; n++) {
      if (n > 0) await this.#options.desk?.bring(window.app_name);
      // Whether it did is seen below: it says that it did not also when it only took long.
      await seat.call("focus_window", { window_id: window.id }, signal, true);
      for (const until = Date.now() + FRONT_MS; ; await Bun.sleep(LOOK_MS / 2)) {
        signal.throwIfAborted();
        if ((await find())?.is_focused) return;
        if (Date.now() >= until) break;
      }
      if (n > 0) throw new Error(NOT_IN_FRONT);
    }
  }

  /**
   * Where the person chose the apps themselves, macOS (since 27) refuses the others, and may ask the person about one of
   * them, which it refuses until they have answered.
   */
  async #do(at: string | undefined, signal: AbortSignal, call: () => Promise<string>): Promise<unknown> {
    const { every = 1_000 } = this.#options.system ?? {};
    const until = Date.now() + APP_MS;
    for (;;) {
      const text = await call();
      if (!isRefused(text) || (await this.#missing()).length > 0) return this.#read(text);
      if (Date.now() > until) throw new Error(appNotPermitted(at));
      await Bun.sleep(every);
      signal.throwIfAborted();
    }
  }

  #asker(seat: Seat, signal: AbortSignal): AskDesktop {
    return async (command, args) => this.#read(await seat.call(command, args, signal));
  }

  /** In a browser a step can lead to another page, so each is by itself there, with what waits for it. */
  async #inSteps(
    { commands_json, timeout_ms, ...args }: Record<string, unknown>,
    call: (args: Record<string, unknown>) => Promise<unknown>,
    isBrowser: (app: string) => Promise<boolean>,
    signal: AbortSignal,
  ): Promise<unknown> {
    const until = Date.now() + Number(timeout_ms);
    const apps = [...new Set(this.#appsOf({ commands_json }))];
    if (!(await Promise.all(apps.map(isBrowser))).includes(true))
      return await call({ commands_json, timeout_ms, ...args });
    const steps: { command: string }[][] = [];
    for (const entry of JSON.parse(String(commands_json)) as { command: string }[])
      if (entry.command === "wait" && steps.length > 0) steps.at(-1)!.push(entry);
      else steps.push([entry]);
    const results: { ok: boolean }[] = [];
    for (const step of steps) {
      const left = { commands_json: JSON.stringify(step), timeout_ms: Math.max(until - Date.now(), 1), ...args };
      try {
        const said = (await call(left)) as { results?: { ok: boolean }[] };
        results.push(...(said.results ?? []));
      } catch (error) {
        // The agent has to hear what was done before.
        if (results.length === 0 || signal.aborted) throw error;
        results.push({ ok: false, ...{ error: (error as Error).message } });
      }
      if (results.some(({ ok }) => !ok)) break;
    }
    return { results };
  }

  async #let<T>(
    user: ComputerUser,
    {
      acts = false,
      needs,
      many = false,
      ms = ACT_MS,
      inFront = false,
      at: goal,
    }: Pick<Act, "acts" | "needs" | "many" | "ms" | "inFront"> & { at?: Seen | undefined },
    apps: string[],
    how: (signal: AbortSignal, seat: Seat) => Promise<T>,
  ): Promise<T> {
    const at = placeOf(user);
    if (!this.isThere) throw new Error(`${at ?? "This computer"} has no apps that agents can use`);
    if (!this.isOffered) throw new Error(`Computer use is turned off in Veynode's settings${on(at)}`);
    if (!this.#isPermitted) {
      const missing = await this.#missing();
      if (missing.length > 0) {
        this.#blocked = { sessionId: user.sessionId, missing };
        this.#options.onChange(this.using);
        await this.#askToPermit(user, missing);
      }
      this.#permitted();
    }
    const granted = "granted" in user ? user.granted : this.#grantedTo(user);
    await granted.get(useOf(at));
    if (needs) await granted.get(needs);
    const { stop, seat } = await this.#take(user, granted, acts, apps);
    const { signal } = stop;
    return await seat.during(async () => {
      if (acts && !inFront) await this.#giveBack(user.sessionId);
      if (acts) await this.#untilLeft(seat, goal, signal);
      if (acts) {
        if (await this.#isCoveredNow(user.sessionId, seat, goal)) seat.hidePointer();
        else await seat.showPointer(user.pointer);
      }
      if (acts && "onAct" in user) user.onAct();
      const late = AbortSignal.timeout(ms);
      const held = new AbortController();
      const watch = many
        ? setInterval(() => {
            const why = this.#options.held(acts);
            if (why !== undefined) held.abort(why);
          }, LOOK_MS)
        : undefined;
      try {
        return await how(AbortSignal.any([signal, late, held.signal]), seat);
      } catch (error) {
        if (signal.aborted) throw new Error(STOPPED, { cause: error });
        if (held.signal.aborted)
          throw new Error(`${held.signal.reason}. Some of the steps were done: look before you go on`, {
            cause: error,
          });
        if (late.aborted)
          throw new Error("No answer in time. It may have been done all the same: look before you do it again", {
            cause: error,
          });
        throw error;
      } finally {
        clearInterval(watch);
        this.#watchCover(user.sessionId);
      }
    });
  }

  /** The person comes first: waits while they click and type in the window that an agent wants to do something in. */
  async #untilLeft(seat: Seat, at: Seen | undefined, signal: AbortSignal): Promise<void> {
    const { rested, patience = PATIENCE_MS } = this.#options;
    if (!rested || !at) return;
    const until = Date.now() + patience;
    for (let left = RESTED_MS - rested(); left > 0; left = RESTED_MS - rested()) {
      const ask = this.#asker(seat, AbortSignal.any([signal, AbortSignal.timeout(WATCH_MS)]));
      const windows = (await ask("list_windows", {}).catch(() => [])) as Placed[];
      if (signal.aborted) throw new Error(STOPPED);
      if (!windowAt(at, windows)?.is_focused) return;
      if (Date.now() + left > until) throw new Error(THEIRS);
      await Bun.sleep(Math.min(left, LOOK_MS * 2));
    }
  }

  /**
   * Whether the person cannot see that window, so that a pointer would be over something else. agent-desktop draws it
   * over all there is, and says of the windows only which is in front: that one has to be over most of it. Goes once
   * agent-desktop draws it right above the window: github.com/vercel-labs/agent-desktop/pull/968. Undefined: it did not say.
   */
  async #isCovered(seat: Seat, at: Seen | undefined, ms = COVERED_MS): Promise<boolean | undefined> {
    if (!at) return false;
    try {
      const ask = this.#asker(seat, AbortSignal.timeout(ms));
      return isCovered(at, (await ask("list_windows", {})) as Placed[]);
    } catch {
      return undefined;
    }
  }

  /** The same for one that is about to act. Whoever clicks again and again in one window does not wait for it each time. */
  async #isCoveredNow(sessionId: string, seat: Seat, at: Seen | undefined): Promise<boolean> {
    const using = this.#using.get(sessionId);
    const known = using?.cover;
    if (known && at && Date.now() < known.until && isSame(known.at, at)) return known.isCovered;
    const covered = (await this.#isCovered(seat, at)) ?? false;
    if (using && at) using.cover = { at, isCovered: covered, until: Date.now() + FADED_MS };
    return covered;
  }

  /** The person may bring another window to the front, or away from there, while the agent is at work. */
  #watchCover(sessionId: string): void {
    const using = this.#using.get(sessionId);
    if (!using) return;
    clearTimeout(using.watch);
    const until = Date.now() + FADED_MS;
    const { seat, cover } = using;
    if (cover) cover.until = until;
    const look = async () => {
      const at = cover?.at ?? using.at;
      if (this.#using.get(sessionId) !== using || (!cover && !seat.isPointerOn)) return;
      const watch = using.watch;
      const covered = await this.#isCovered(seat, at, WATCH_MS);
      if (cover && covered !== undefined) cover.isCovered = covered;
      // Something was done meanwhile, which goes on watching.
      if (using.watch !== watch || this.#using.get(sessionId) !== using) return;
      if (covered) seat.hidePointer();
      if (Date.now() < until && (cover || !covered)) later();
    };
    const later = () => {
      using.watch = setTimeout(() => void look(), COVERED_MS);
      using.watch.unref();
    };
    later();
  }

  /** The session's turn is over: another may have the screen, and what was declined may be asked for again. */
  release(sessionId: string): void {
    this.#consents.get(sessionId)?.release();
    if (this.#using.has(sessionId)) this.#letGo(sessionId);
  }

  /** The person wants it to end: what runs is given up, and nothing is allowed any more. */
  stop(sessionId: string): void {
    if (this.#blocked?.sessionId === sessionId) this.#unblock();
    this.giveUp(sessionId);
  }

  /** The same, but what the system does not permit yet is still shown. */
  giveUp(sessionId: string): void {
    this.#consents.get(sessionId)?.revoke();
    this.#permits.get(sessionId)?.abort(new Error(STOPPED));
    this.#permits.delete(sessionId);
    this.#stops.get(sessionId)?.abort();
    this.#stops.delete(sessionId);
    this.release(sessionId);
  }

  async close(): Promise<void> {
    await Promise.all(this.#seats.map((seat) => seat.end()));
  }

  /** What the person lets the agent of that session do, once they were asked. */
  consentOf(sessionId: string): Consent | undefined {
    return this.#consents.get(sessionId);
  }

  #grantedTo({ sessionId, ask, isBypassed = () => false, isAuto = () => false }: OwnUser): Granted {
    const consent =
      this.#consents.get(sessionId) ?? new Consent(new Allowances(() => this.#options.onAllowed?.(sessionId)));
    this.#consents.set(sessionId, consent);
    consent.isBypassed = isBypassed;
    consent.isAuto = isAuto;
    return { get: (need) => consent.get(ask, need), has: (id) => consent.has(id) };
  }

  /** One that nobody has, and the one it had before if that is so. */
  #seatFor(sessionId: string): Seat {
    const taken = new Set([...this.#using.values()].map(({ seat }) => seat));
    const before = this.#before.get(sessionId);
    const seat =
      before && !taken.has(before) ? before : (this.#seats.find((one) => !taken.has(one)) ?? this.#addSeat());
    this.#before.set(sessionId, seat);
    return seat;
  }

  #addSeat(): Seat {
    const { program, holder } = this.#options;
    const nth = this.#seats.length + 1;
    const seat = new Seat(nth === 1 ? SESSION : `${SESSION}-${nth}`, { program: program!, holder }, () => {
      // Something the agent does in the background may have come after its turn.
      for (const [sessionId, one] of this.#using) if (one.seat === seat) this.#letGo(sessionId);
    });
    this.#seats.push(seat);
    this.#limits.set(seat, new Limits(this.#options.kept));
    return seat;
  }

  /** The apps that a command does something in, as far as is known. */
  #appsOf({ app, window_id, commands_json, ...args }: Record<string, unknown>): string[] {
    const inside = entriesOf(commands_json).flatMap((one) => this.#appsOf(one));
    const known = [window_id, ...refsOf(args).map(snapshotOf)].map((id) => this.#placeOf.get(String(id))?.app);
    return [typeof app === "string" ? app : undefined, ...known, ...inside].filter((name) => name !== undefined);
  }

  /** Where a command does something or looks. Of a ref that is not known any more agent-desktop is asked. */
  async #placesOf(
    ask: AskDesktop,
    limits: Limits,
    { commands_json, ...args }: Record<string, unknown>,
  ): Promise<Seen[]> {
    const { app, window_id, ms, window: title } = args;
    // It only waits: for some time, or for a window that is not there yet. Where keys go is found out by itself.
    if (ms !== undefined || title !== undefined || args.combo !== undefined) return [];
    const places: Seen[] = [];
    for (const one of entriesOf(commands_json)) places.push(...(await this.#placesOf(ask, limits, one)));
    for (const ref of refsOf(args)) {
      const id = snapshotOf(ref);
      const known = this.#placeOf.get(id);
      if (!known || (known.window_id === undefined && (await limits.isBrowser(ask, known.app)))) {
        const { app, window } = (await ask("snapshot", { root: ref, max_depth: 1 })) as Snapshot;
        this.#keep(id, app, window?.id ?? "");
      }
      const place = this.#placeOf.get(id);
      if (place) places.push({ app: place.app, window_id: place.window_id || undefined });
    }
    if (typeof window_id === "string") {
      if (!this.#placeOf.has(window_id)) this.#learn({}, await ask("list_windows", {}));
      places.push({ app: this.#placeOf.get(window_id)?.app, window_id });
    } else if (typeof app === "string") places.push({ app });
    else if (commands_json === undefined && refsOf(args).length === 0) places.push({});
    return places;
  }

  /** Where the keys of these commands go: agent-desktop sends them to an app, and not to one of its windows. */
  async #keysOf(ask: AskDesktop, limits: Limits, given: Command, keysTo: string | undefined): Promise<Seen[]> {
    const places: Seen[] = [];
    for (const { command, args } of commandsOf(given)) {
      // Typed key by key they are keys as well.
      const isTyped = command === "type" && args.interval_ms !== undefined;
      const app = isTyped ? this.appOf(String(args.ref_id)) : command === "press" ? args.app : undefined;
      if (typeof app !== "string") continue;
      const window = await limits.keyWindow(ask, app);
      if (window && keysTo !== undefined && window.id !== keysTo) throw new Error(keysElsewhere(app, window, keysTo));
      places.push({ app, window_id: window?.id });
    }
    return places;
  }

  /** The app that a ref or a window is of, as far as is known. */
  appOf(id: string | undefined): string | undefined {
    if (id === undefined) return undefined;
    return this.#placeOf.get(id.startsWith("@") ? snapshotOf(id) : id)?.app;
  }

  /** The window that a ref is in, as far as is known. */
  windowOf(ref: string): string | undefined {
    return this.#placeOf.get(snapshotOf(ref))?.window_id || undefined;
  }

  /** The window that the last ref in it is of. */
  #windowOfRefs(args: Record<string, unknown>): string | undefined {
    const refs = [args, ...entriesOf(args.commands_json)].flatMap(refsOf);
    return refs.map((ref) => this.#placeOf.get(snapshotOf(ref))?.window_id).findLast(Boolean);
  }

  /** Where a command does something or looks, as far as is known: of several the last one. */
  #placeIn({ app, window_id, commands_json, ...args }: Record<string, unknown>): Seen | undefined {
    const inside = entriesOf(commands_json).map((one) => this.#placeIn(one));
    const known = refsOf(args).map((ref) => this.#placeOf.get(snapshotOf(ref)));
    const all = [...inside, ...known].filter((one) => one !== undefined);
    const place = all.at(-1);
    // Of no window, as a menu is, or of two.
    const wide =
      all.some((one) => ("wide" in one && one.wide) || one.window_id === "") ||
      new Set(all.map((one) => one.window_id ?? one.app)).size > 1;
    if (place) return { app: place.app, window_id: place.window_id || undefined, ...(wide && { wide }) };
    if (typeof window_id === "string") return { window_id };
    return typeof app === "string" ? { app } : undefined;
  }

  #goTo(sessionId: string, at: Seen | undefined): void {
    const using = this.#using.get(sessionId);
    if (!using || !at) return;
    using.at = at;
    this.#options.onPlace?.();
  }

  #keep(id: string | undefined, app: string | undefined, window_id: string | undefined): void {
    if (id === undefined || app === undefined) return;
    this.#placeOf.delete(id);
    this.#placeOf.set(id, { app, window_id });
    if (this.#placeOf.size > MOST_KNOWN) this.#placeOf.delete(this.#placeOf.keys().next().value!);
  }

  /** Where the windows and refs of an answer are. */
  #learn(args: Record<string, unknown>, said: unknown): void {
    if (Array.isArray(said)) {
      for (const { id, app_name } of said as Window[]) this.#keep(id, app_name, id);
      return;
    }
    const { app = this.#appsOf(args)[0], window } = (said ?? {}) as Snapshot;
    this.#keep(window?.id, app, window?.id);
    const [ref] = JSON.stringify(said)?.match(/@\w+:e\d+/) ?? [];
    const asked = typeof args.window_id === "string" ? args.window_id : undefined;
    if (ref === undefined) return;
    // An answer about one thing does not say where that is.
    const id = snapshotOf(ref);
    this.#keep(id, app, window?.id ?? asked ?? this.#placeOf.get(id)?.window_id);
  }

  #read(text: string): unknown {
    let said: Envelope;
    try {
      said = JSON.parse(text) as Envelope;
    } catch {
      // It says so when it did not understand the call.
      throw new Error(text || "agent-desktop said nothing");
    }
    if (said.ok) return said.data;
    // Taken back in the system's settings since.
    if (said.error?.code === "PERM_DENIED") this.#isPermitted = false;
    const error = JSON.stringify(said.error);
    throw new Error(explained(error));
  }

  /** Passes once the system permits it. */
  async #askToPermit(user: ComputerUser, missing: ComputerPermission[]): Promise<void> {
    const at = placeOf(user);
    const { system } = this.#options;
    if (!system) throw new Error(notPermitted(missing, at));
    const need = systemNeed(missing, at);
    if ("granted" in user) {
      // The computer of that agent waits for it, and calls again then. One from before does not, and is back at once.
      await user.granted.get({ ...need, once: "always" });
      await system.open(missing);
      throw new Error(
        `The settings of ${at} are open now. Tell the person to allow it there, and do the same again then`,
      );
    }
    const { sessionId } = user;
    const stop = this.#permits.get(sessionId) ?? new AbortController();
    this.#permits.set(sessionId, stop);
    const consent = this.#grantedTo(user);
    const { id, title } = useOf();
    await consent.get({
      ...need,
      ...{ once: false, longer: "Allow" },
      // Who does all that has said yes to the use too.
      ...(!consent.has(USE) && { always: { id, title } }),
      does: (say) => permit(system, { card: need.card!, say, signal: stop.signal }),
    });
  }

  #permitted(): void {
    // Those that run began without it.
    if (this.#lacked) for (const seat of this.#seats) if (!this.#isUsed(seat)) void seat.end();
    this.#lacked = false;
    this.#isPermitted = true;
    this.#unblock();
  }

  #isUsed(seat: Seat): boolean {
    return [...this.#using.values()].some((one) => one.seat === seat);
  }

  async #missing(): Promise<ComputerPermission[]> {
    const missing = await (this.#options.system?.missing() ?? this.#missingForSeat());
    if (missing.length > 0) this.#lacked = true;
    return missing;
  }

  async #missingForSeat(): Promise<ComputerPermission[]> {
    const seat = this.#seats[0] ?? this.#addSeat();
    const said = this.#read(await seat.during(() => seat.call("permissions", {}))) as Record<
      string,
      { state?: string }
    >;
    return (["accessibility", "screen_recording"] as const).filter((name) => said[name]?.state === "denied");
  }

  /** Waits a while until it may. What it does something in is from then on this session's, until its turn ends. */
  async #take(user: ComputerUser, granted: Granted, acts: boolean, apps: string[]) {
    const { sessionId } = user;
    const until = Date.now() + (this.#options.patience ?? PATIENCE_MS);
    for (;;) {
      const why =
        this.#takenBy(sessionId, acts ? apps : [], placeOf(user)) ??
        ("held" in user ? user.held : undefined) ??
        this.#options.held(acts);
      // From here on nothing may wait until it is this session's, or two could find it free.
      if (why === undefined) break;
      if ("onHeld" in user) user.onHeld(why);
      if ("onHeld" in user || Date.now() >= until) throw new Error(heldBy(why));
      await Bun.sleep(LOOK_MS);
    }
    // Stopped while it waited.
    if (!granted.has(USE)) throw new Error(STOPPED);
    let using = this.#using.get(sessionId);
    if (!using) {
      using = { seat: this.#seatFor(sessionId), apps: new Set() };
      this.#using.set(sessionId, using);
      this.#options.onChange(this.using);
    }
    if (acts) for (const app of apps) using.apps.add(app.toLowerCase());
    const stop = this.#stops.get(sessionId) ?? new AbortController();
    this.#stops.set(sessionId, stop);
    return { stop, seat: using.seat };
  }

  /** Two in one app would click into what the other one does. */
  #takenBy(sessionId: string, apps: string[], at = "this computer"): string | undefined {
    for (const [other, { apps: theirs }] of this.#using) {
      const app = other === sessionId ? undefined : apps.find((one) => theirs.has(one.toLowerCase()));
      if (app !== undefined) return `Another chat uses ${app} on ${at}`;
    }
    return !this.#using.has(sessionId) && this.#using.size >= MOST_AT_ONCE
      ? `${MOST_AT_ONCE} other chats use ${at}`
      : undefined;
  }

  #unblock(): void {
    if (!this.#blocked) return;
    this.#blocked = undefined;
    this.#options.onChange(this.using);
  }

  #letGo(sessionId: string): void {
    const using = this.#using.get(sessionId);
    void this.#giveBack(sessionId);
    this.#using.delete(sessionId);
    clearTimeout(using?.watch);
    using?.seat.hidePointer();
    this.#options.onChange(this.using);
  }
}

type Box = { x: number; y: number; width: number; height: number };
type Placed = {
  id: string;
  app_name: string;
  is_focused?: boolean;
  visible?: boolean;
  minimized?: boolean;
  bounds?: Box;
};
type Display = { id: string; bounds: Box };
/** What the person had in front, until the agent has seen what its mouse rests on. */
type Lent = { taken: Taken; timer: Timer; isTouched: () => boolean };

/** What was found of a window, and until when it is looked at again and again. */
type Cover = { at: Seen; isCovered: boolean; until: number };

const isSame = (one: Seen, other: Seen) =>
  one.window_id !== undefined && other.window_id !== undefined
    ? one.window_id === other.window_id
    : one.app !== undefined && one.app.toLowerCase() === other.app?.toLowerCase();

const isShown = ({ visible, minimized, bounds }: Placed) => bounds && visible !== false && !minimized;

/** Of an app it is the window in front. */
function windowAt({ app, window_id }: Seen, windows: Placed[]): Placed | undefined {
  if (window_id !== undefined) return windows.find(({ id }) => id === window_id);
  const its = windows.filter(({ app_name }) => app_name.toLowerCase() === app?.toLowerCase());
  return its.find(({ is_focused }) => is_focused) ?? its.find(isShown) ?? its[0];
}

function isCovered(at: Seen, windows: Placed[]): boolean {
  const window = windowAt(at, windows);
  if (!window) return false;
  if (!isShown(window)) return true;
  const front = windows.find(({ is_focused }) => is_focused);
  if (!front?.bounds || front.id === window.id) return false;
  const { width, height } = window.bounds!;
  return overlap(front.bounds, window.bounds!) > (width * height) / 2;
}

/** The display with most of that window on it. */
function displayOf(at: Seen, windows: Placed[], displays: Display[]): string | undefined {
  const window = windowAt(at, windows.filter(isShown));
  if (!window) return undefined;
  const on = displays.map(({ id, bounds }) => ({ id, size: overlap(window.bounds!, bounds) }));
  const most = on.toSorted((a, b) => b.size - a.size)[0];
  return most && most.size > 0 ? most.id : undefined;
}

function overlap(a: Box, b: Box): number {
  const across = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const down = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  return Math.max(across, 0) * Math.max(down, 0);
}

/** What an answer says of where it is from. */
type Snapshot = { app?: string; window?: { id?: string } };
/** A ref is good for one snapshot, whose id it begins with. */
const snapshotOf = (ref: string): string => ref.slice(1).split(":")[0]!;
const refsOf = ({ ref_id, from, to, element, root }: Record<string, unknown>): string[] =>
  [ref_id, from, to, element, root].filter((ref) => typeof ref === "string");
type Command = { command: string; args: Record<string, unknown> };
/** Those of a `batch`, or the one there is. */
const commandsOf = (one: Command): Command[] =>
  typeof one.args.commands_json === "string" ? (JSON.parse(one.args.commands_json) as Command[]) : [one];
/** What each command of a `batch` is given. */
const entriesOf = (commands_json: unknown): Record<string, unknown>[] =>
  typeof commands_json === "string" ? (JSON.parse(commands_json) as Command[]).map(({ args }) => args) : [];

const keysElsewhere = (app: string, { id, title = "" }: Window, keysTo: string) =>
  `The keys of ${app} go to its window ${id} ${JSON.stringify(title)} now, and not to ${keysTo}. Nothing was pressed. ` +
  `Click a button or a link in ${keysTo} instead`;

const MAY_BE_ELSEWHERE =
  "It may still be there, on another desktop of the person's or behind an app in full screen. Look at computer_windows " +
  "again in a while or ask them, and do not open the same once more";

/** What to do about an error of agent-desktop's, which knows neither these tools nor the person. */
const ADVICE: [RegExp, string][] = [
  [
    /another Space/,
    "No picture can be taken of it there, but computer_look, computer_find and clicks work as ever: go on with these",
  ],
  [
    /takes key focus|"focus_steal"/,
    "It opens something that comes to the front, such as a menu or a dialog. For an option use computer_select, for a " +
      "menu's item click that with `part` menubar of computer_look, or else computer_mouse. Do not click it again",
  ],
  [
    /window covers that point/,
    "A place can only be clicked where nothing is over it. Click a ref or a `name` instead: that works behind other windows",
  ],
  [
    /exceeded its deadline|deadline exhausted/,
    "The app is slow, or has very much in it. Read only a part: computer_look with `outline`, and then one with `inside`",
  ],
  [/"WINDOW_NOT_FOUND"|"window_without_accessibility_element"/, MAY_BE_ELSEWHERE],
  [
    /"target_disabled_app_inactive"/,
    "It works only while its app is in front. computer_mouse does that, once the person allows it. Do not click it again",
  ],
  [/occluded by/, "Something is over it: close that first, or scroll it away. Do not click it again before"],
  [
    /live offscreen state/,
    "It could not be scrolled into view. It may be in a tab, a menu or a part that is folded up: open that first",
  ],
  [/Post-action state does not match/, "Look whether it is as it should be now, and do not do it again before"],
];
export function explained(error: string): string {
  const [, advice] = ADVICE.find(([about]) => about.test(error)) ?? [];
  return advice === undefined ? error : `${error}\n${advice}`;
}

/** Behind what happens on another computer than the agent's. */
export const on = (at: string | undefined): string => (at === undefined ? "" : ` on ${at}`);

/** Nothing was done then, so that it can be done again. */
function isRefused(text: string): boolean {
  try {
    const { ok, error } = JSON.parse(text) as Envelope;
    return !ok && error?.code === "PERM_DENIED" && error.disposition?.delivery === "not_delivered";
  } catch {
    return false;
  }
}

const appNotPermitted = (at: string | undefined) =>
  `macOS does not let Veynode use that app${on(at)}. Tell the person to allow it where macOS asks or, if it does not ask, to ` +
  `add the app in System Settings > Privacy & Security > System & App Protection Override > Veynode Computer Use. Do the ` +
  `same again once they have. Do not try other ways`;

const notPermitted = (missing: ComputerPermission[], at: string | undefined) =>
  `macOS does not let Veynode do this yet: ${missing.map((name) => PERMISSION_NAMES[name]).join(" and ")} is missing. ` +
  `Tell the person to open Settings > Computers in Veynode${on(at)} and choose that computer, which shows how to allow it. Do not try other ways`;
