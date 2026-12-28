import { beginning } from "@veynode/protocol/printed";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { z } from "zod";

import { smallPicture } from "../bench/windows";
import { tidyAway } from "../store/held";
import { type Act, type Computer, type ComputerUser, explained, on, placeOf, STOPPED } from "./computer";
import { changesIn, isSameWindow, type Looked } from "./computer-changes";
import { NotFound, search, theOne, type Use } from "./computer-finding";
import { lineOf, type Node } from "./computer-lines";
import { isBar } from "./computer-limits";
import { type FieldHands, isUnproven, madeSure, valueOf } from "./computer-typing";
import type { Need } from "./consent";
import type { SecretTarget } from "./secret";
import { define, type OwnTool } from "./tool";

/** Of one answer. A browser's window can have a hundred times that. */
const MOST_TEXT = 30_000;
/** The longer side of a picture, in pixels. */
const MOST_PIXELS = 1400;

/** What no tool can see to, so that it stands before what they are for. */
export const COMPUTER_RULES = `In apps click and type with the computer_* tools and not with a script such as osascript: the \
person then sees your pointer. Never repeat a click because it took long. ask_secret and hand_over are for this computer \
only: what needs a password on another one, the person does there by themselves.`;

export const COMPUTER_INSTRUCTIONS = `The computer_* tools see and use the apps of this computer, or of another one \
of the person's where they take a \`computer\`, in the background. Use them when the person asks for something in an \
app, and not for what a command, a file or an API does. computer_look first: it gives each thing in a window a ref. \
When you know the next steps, do them in one computer_do, which also says what is in the window then: much faster. \
After other clicks look again.`;

const ref = z.string().describe("A ref from computer_look or computer_find");
const app = z.string().min(1).describe("The app's name, as in computer_windows");
const where = {
  app: app.optional(),
  window: z.string().optional().describe("The id of a window, from computer_windows"),
};
const called = z.string().min(1).optional();
const NAME =
  "Without a ref: what it is called, with `app` or `window`. Of several you get the refs, and nothing is done";
const doing = z
  .string()
  .max(80)
  .optional()
  .describe(
    "What this is for, in a few words of the person's language, who reads it in the chat: Fill in the description",
  );

const mouse = (at: string | undefined): Need => ({
  id: "mouse",
  title: `Use the real mouse${on(at)}`,
  text: "The agent wants to move the mouse itself, which it cannot do in the background. Keep your hands off it meanwhile.",
  once: true,
  bypassed: true,
});
const opening = (name: string, at: string | undefined): Need => ({
  id: `open ${name.toLowerCase()}`,
  title: `Open ${name}${on(at)}`,
  text: `The agent wants to open ${name} on ${at ?? "this computer"}.`,
  once: true,
  bypassed: true,
  auto: true,
});

const closing = (name: string, at: string | undefined): Need => ({
  id: `close ${name.toLowerCase()}`,
  title: `Close ${name}${on(at)}`,
  text: `The agent wants to close ${name} on ${at ?? "this computer"}, with all of its windows.`,
  once: true,
  bypassed: true,
});
const pasting = (at: string | undefined): Need => ({
  id: "clipboard",
  title: `Read the clipboard${on(at)}`,
  text: `The agent wants to read what was copied last on ${at ?? "this computer"}. That can be anything, a password too.`,
  once: true,
  bypassed: true,
});

const copying = (at: string | undefined): Need => ({
  id: "copy",
  title: `Write to the clipboard${on(at)}`,
  text: `The agent wants to put a text on the clipboard of ${at ?? "this computer"}, in place of what was copied last.`,
  once: true,
  bypassed: true,
});

/** A window as it was when its picture was taken, and how large that is. */
type Pictured = { picture: Size; bounds: Size };
/**
 * By the id of a window: the last picture the agent has of it, and what it has read there. `slow`: those with too much in
 * them to search at once. `open`: the windows of an app when it was used last.
 */
export type Known = {
  pictured: Map<string, Pictured>;
  looked: Map<string, Looked>;
  slow: Set<string>;
  open: Map<string, { windows: Window[]; at: number }>;
};
export const knownNothing = (): Known => ({
  ...{ pictured: new Map(), looked: new Map() },
  ...{ slow: new Set(), open: new Map() },
});
type Size = { width: number; height: number };

/**
 * After a click agent-desktop looks for a menu that may have opened, and searches until its time is up when something in
 * the window does not answer: 5 s by itself, for a click that was done in 0.3 s.
 */
const CLICK_MS = 1500;
const wasNotDone = (error: unknown) =>
  error instanceof Error && error.message.includes('"TIMEOUT"') && error.message.includes('"not_delivered"');

/** Together with the look that follows, less than an agent waits for an answer. */
const STEPS_MS = 40_000;
/** Until a window shows what came of the last step, where the agent does not say what to wait for. */
const SETTLE_MS = 300;
/** Behind another agent's click one waits longer than for its own, and here nobody tries again. */
const STEP_CLICK_MS = 4000;
/** How long a page that was opened may take, and how often one looks whether it is there. */
const LOADS_MS = 10_000;
/** By then it has said something, or is called as the one before it. */
const BEGINS_MS = 4_000;
const AGAIN_MS = 500;
/** A window that takes longer to read is not read again after each click. */
const QUICK_MS = 2_500;
/** What is called so may come a moment later, as after the click before. */
const COMES_MS = 1_500;
/** The windows of an app are asked for again when they were seen longer ago. */
const OPEN_MS = 30_000;
/** What is in a window that has just opened is told at once when it is no more than this. */
const MOST_OPENED = 2_500;
/** So often one scrolls towards something, each time by this much. */
const MOST_SCROLLS = 6;
const SCROLL = 5;
const opens = z.enum(["window", "menu", "sheet", "popover", "alert"]);
const step = z.object({
  do: z.enum(["click", "right_click", "type", "replace", "press", "select", "scroll", "wait"]),
  ref: ref.optional().describe("For all but press; for wait with `value`"),
  name: called.describe("Instead of a ref: what it is called, also for what only a step before brings up"),
  text: z.string().optional().describe("What to type, the option to select, or what wait waits for in the app"),
  keys: z.string().optional().describe("For press, such as return or tab"),
  direction: z.enum(["up", "down", "left", "right"]).optional().describe("For scroll"),
  value: z.string().optional().describe("For wait: until the ref has this value"),
  opens: opens.optional().describe("For wait: until the step before has opened one"),
  closes: opens.optional().describe("For wait: until the step before has closed one"),
  seconds: z.number().min(0.1).max(20).optional().describe("For wait: how long at most"),
});
type Step = z.output<typeof step>;
type In = { app: string; window_id: string | undefined };

/** A step as agent-desktop's `batch` takes it. */
function entryOf(one: Step, window: In): { command: string; args: Record<string, unknown> } {
  const { do: what, ref, text, keys, direction } = one;
  const need = <Value>(value: Value | undefined, name: string): Value => {
    if (value === undefined) throw new Error(`${what} needs \`${name}\``);
    return value;
  };
  if (what === "press") return { command: "press", args: { app: window.app, combo: need(keys, "keys") } };
  if (what === "wait") return { command: "wait", args: waitOf(one, window) };
  const ref_id = need(ref, "ref");
  if (what === "type") return { command: "type", args: { ref_id, text: need(text, "text") } };
  if (what === "replace") return { command: "set-value", args: { ref_id, value: need(text, "text") } };
  if (what === "scroll") return { command: "scroll", args: { ref_id, direction: direction ?? "down", amount: 3 } };
  const quick = { ref_id, timeout_ms: STEP_CLICK_MS };
  if (what === "select") return { command: "select", args: { ...quick, value: need(text, "text") } };
  return { command: what === "click" ? "click" : "right-click", args: quick };
}

/** An event counts from before the step it follows: agent-desktop looks ahead for it in a `batch`. */
function waitOf({ ref, text, value, opens, closes, seconds = 5 }: Step, { app, window_id }: In) {
  const ms = Math.round(seconds * 1000);
  const all = [
    ...(text === undefined ? [] : [{ app, window_id, text }]),
    ...(value === undefined ? [] : [{ element: ref, predicate: "value", value }]),
    ...(opens === undefined ? [] : [opens === "window" ? { app, event: "window-opened" } : { app, surface: opens }]),
    ...(closes === undefined ? [] : [{ app, event: closes === "window" ? "window-closed" : "surface-dismissed" }]),
  ];
  if (all.length > 1) throw new Error("wait waits for one thing: `text`, `value`, `opens` or `closes`");
  if (value !== undefined && ref === undefined) throw new Error("wait needs the `ref` that is to have the `value`");
  return all[0] ? { ...all[0], timeout: ms } : { ms };
}

/** The tools by which an agent sees and uses the apps of this computer: those of agent-desktop's it needs, in short. */
export function computerTools(computer: Computer, user: ComputerUser, known: Known = knownNothing()): OwnTool[] {
  const { pictured, looked } = known;
  const at = placeOf(user);
  const look = async (
    command: string,
    args: Record<string, unknown>,
    more: Pick<Act, "ms" | "sees" | "titled"> = {},
  ) => {
    const once = () => computer.run(user, { command, args, ...more });
    return await once().catch((error: unknown) => {
      if (isHiccup(error)) return once();
      throw error;
    });
  };
  const act = async (
    command: string,
    args: Record<string, unknown>,
    more: Pick<Act, "real" | "needs" | "keysTo" | "inFront"> = {},
  ) => outcomeOf(await computer.run(user, { command, args, acts: true, ...more }));
  const fields: FieldHands = {
    get: (ref_id, property) => look("get", { ref_id, property }),
    act: (command, args) => computer.run(user, { command, args, acts: true }),
    rest: (ms) => look("wait", { ms }),
  };
  /** Puts a text into a field, and does not say that it is there before the field does. */
  const write = async (ref_id: string, text: string, replace: boolean): Promise<string> => {
    const before = replace ? undefined : await valueOf(fields, ref_id);
    const said = await (replace ? act("set_value", { ref_id, value: text }) : act("type", { ref_id, text })).catch(
      (error: Error) => {
        if (isUnproven(error.message)) return undefined;
        throw error;
      },
    );
    return said ?? (await madeSure(fields, { ref: ref_id, text, replace, before }));
  };
  type In = { app?: string | undefined; window?: string | undefined };
  /** Several windows of an app: the agent hears at once which. */
  const which = async <T>({ app }: In, does: () => Promise<T>): Promise<T> => {
    try {
      return await does();
    } catch (error) {
      const { message } = error as Error;
      if (app === undefined || !/More than one window matches/.test(message)) throw error;
      throw new Error(
        `${app} has several windows. Say which \`window\`:\n${windowsOf(await windows({ app }, { titled: true }))}`,
        {
          cause: error,
        },
      );
    }
  };
  /** The ref of what is called so in a window, or in a menu that is open there. */
  const pick = async (name: string, use: Use, { app, window }: In): Promise<string> => {
    if (app === undefined && window === undefined)
      throw new Error("Say in which `app` or `window` it is, or its `ref`");
    const until = Date.now() + COMES_MS;
    for (;;) {
      try {
        const { matches } = await which({ app }, () =>
          search((command, args) => look(command, args), { app, window_id: window }, { text: name }, known.slow),
        );
        return theOne(matches, name, use);
      } catch (error) {
        if (!(error instanceof NotFound)) throw error;
        const inMenu = { app, window_id: window, surface: "menu", text: name, limit: 30 };
        const menu = (await look("find", inMenu).catch(() => undefined)) as { matches?: Node[] } | undefined;
        if (menu?.matches?.some(({ ref_id }) => ref_id !== undefined)) return theOne(menu.matches, name, use);
        if (Date.now() >= until) throw error;
        await look("wait", { ms: AGAIN_MS });
      }
    }
  };
  /** What a tool is to do something with, by its ref or by what it is called. */
  const target = async (given: In & { ref?: string | undefined; name?: string | undefined }, use: Use) => {
    if (given.ref !== undefined) return given.ref;
    if (given.name === undefined) throw new Error("Say which `ref`, or what it is called as `name`");
    return await pick(given.name, use, given);
  };
  /** An app that was too busy for that gets the whole time, once it is sure that nothing was clicked. */
  const click = async (command: string, args: Record<string, unknown> & { ref_id: string }) => {
    const once = () =>
      act(command, { ...args, timeout_ms: CLICK_MS }).catch((error: unknown) => {
        if (wasNotDone(error)) return act(command, args);
        throw error;
      });
    return await once().catch(async (error: unknown) => {
      if (!isOutOfSight(error)) throw error;
      return await reach(args.ref_id, once, error);
    });
  };
  /** Scrolls towards something as a person does, where the app itself did not bring it into view. */
  const reach = async (ref_id: string, does: () => Promise<string>, why: unknown): Promise<string> => {
    const window = computer.windowOf(ref_id);
    let before: string | undefined;
    for (let n = 0; n < MOST_SCROLLS; n++) {
      const [said, all] = await Promise.all([look("get", { ref_id, property: "bounds" }), windows({})]).catch(() => []);
      const its = (said as { value?: Partial<Box> } | undefined)?.value;
      const around = all?.find(({ id }) => id === window)?.bounds;
      const direction = its && around && directionTo(its, around);
      // It does not move, or nobody knows where it is.
      if (!direction || JSON.stringify(its) === before) throw why;
      before = JSON.stringify(its);
      await act("scroll", { ref_id, direction, amount: SCROLL }).catch(() => {
        throw why;
      });
      try {
        return await does();
      } catch (error) {
        if (!isOutOfSight(error)) throw error;
      }
    }
    throw why;
  };
  /** With `skeleton` only what is around the rest, and that by itself for a window that is too much to read at once. */
  const see = async (args: Record<string, unknown>, more: Pick<Act, "sees"> = {}, skeleton = false) => {
    const outline = async () => treeOf(await look("snapshot", { ...args, compact: true, skeleton: true }, more));
    if (skeleton) return await outline();
    const began = Date.now();
    const said = await look("snapshot", { max_depth: 20, ...args, compact: true }, more);
    const all = linesOf(said);
    const id = (said as { window?: { id?: string } } | null)?.window?.id;
    if (id !== undefined && args.root === undefined && (args.surface ?? "window") === "window")
      looked.set(id, { args: { max_depth: 20, ...args }, lines: all.split("\n"), ms: Date.now() - began });
    return all.length <= MOST_TEXT ? all : `${await outline()}\n${TOO_MUCH}`;
  };
  const windows = async (args: Record<string, unknown>, more: Pick<Act, "titled"> = {}) =>
    ((await look("list_windows", args, more)) as Window[]).filter((window) => !isBar(window));
  /** The windows of an app as they were before something is done there. */
  const openIn = async (app: string): Promise<Window[]> => {
    const last = known.open.get(app);
    if (last && Date.now() - last.at < OPEN_MS) return last.windows;
    return await windows({ app }, { titled: true });
  };
  /** Which windows came and went by what was done, and what is in the first new one. */
  const cameAndWent = async (app: string, before: Window[]): Promise<string[]> => {
    const now = await windows({ app }, { titled: true });
    known.open.set(app, { windows: now, at: Date.now() });
    const had = new Map(before.map((one) => [one.id, one]));
    const come = now.filter(({ id }) => !had.has(id));
    const gone = before.filter(({ id }) => !now.some((one) => one.id === id));
    const renamed = now.filter(({ id, title }) => title && had.has(id) && had.get(id)!.title !== title);
    const lines = [
      ...come.map(({ id, title }) => `It opened the window ${id} ${JSON.stringify(title ?? "")}`),
      ...gone.map(({ id, title }) => `The window ${id} ${JSON.stringify(title ?? "")} is closed`),
      ...renamed.map(({ id, title }) => `The window ${id} is called ${JSON.stringify(title)} now`),
    ];
    const [first] = come;
    if (first === undefined) return lines;
    const inside = await see({ window_id: first.id }).catch(() => "");
    return [...lines, ...(inside !== "" && inside.length <= MOST_OPENED ? [`In ${first.id}:\n${inside}`] : [])];
  };
  /**
   * Does something in a window, and says what came of it: the windows that it opened or closed, and what is another in
   * this one, if the agent has read it before.
   */
  const andLook = async (window: string | undefined, does: () => Promise<string>, app?: string): Promise<string> => {
    const its = app ?? computer.appOf(window);
    const had = its === undefined ? undefined : await openIn(its).catch(() => undefined);
    const lines = [await does()];
    const before = window === undefined ? undefined : looked.get(window);
    const isRead = before !== undefined && before.ms <= QUICK_MS;
    if (had || isRead) await look("wait", { ms: SETTLE_MS }).catch(() => {});
    // What cannot be told is no reason to say that it was not done.
    const news = had ? await cameAndWent(its!, had).catch(() => []) : [];
    lines.push(...news);
    if (
      window === undefined ||
      !isRead ||
      news.some((line) => line.startsWith(`The window ${window} `) && line.endsWith(" is closed"))
    )
      return lines.join("\n");
    try {
      const { app: _, ...args } = before.args;
      await see({ ...args, window_id: window });
      lines.push(changesIn(before.lines, looked.get(window)!.lines));
    } catch (error) {
      looked.delete(window);
      lines.push(`The window cannot be read now: ${(error as Error).message}`);
    }
    return lines.join("\n");
  };
  /** Waits until what is in a window stays as it is. */
  const settled = async (args: Record<string, unknown>, ms: number): Promise<string> => {
    const until = Date.now() + ms;
    const read = async () => linesOf(await look("snapshot", { max_depth: 20, ...args, compact: true }));
    let before = (await read()).split("\n");
    while (Date.now() < until) {
      await look("wait", { ms: AGAIN_MS });
      const now = (await read()).split("\n");
      if (isSameWindow(before, now)) return "Nothing in it changes any more";
      before = now;
    }
    return "It still changes";
  };
  /** The window that shows a page that was just opened, once it says which that is. Undefined: it may be any. */
  const opened = async (app: string, before: Window[]): Promise<{ all: Window[]; id: string | undefined }> => {
    const [until, begins] = [Date.now() + LOADS_MS, Date.now() + BEGINS_MS];
    const titles = new Map(before.map(({ id, title }) => [id, title]));
    let last = "";
    for (;;) {
      await look("wait", { ms: AGAIN_MS });
      const all = await windows({ app }, { titled: true });
      const others = all.filter(({ id, title }) => titles.get(id) !== title);
      const now = JSON.stringify(others.map(({ id, title }) => [id, title]));
      // The title of a page comes after the address it has at first.
      const isThere = others.length > 0 ? now === last || Date.now() > until : Date.now() > begins;
      const [one, ...more] = others.length > 0 ? others : all;
      if (isThere) return { all, id: more.length === 0 ? one?.id : undefined };
      last = now;
    }
  };
  /** Where something is in its window, as parts of that. */
  const partOf = async (ref_id: string, around: Box) => {
    const { value } = ((await look("get", { ref_id, property: "bounds" })) ?? {}) as { value?: Partial<Box> };
    const { x, y, width = 0, height = 0 } = value ?? {};
    if (x === undefined || y === undefined || around.x === undefined || around.y === undefined)
      throw new Error("Nobody says where that part is. Take a picture without `inside`");
    const [left, top] = [Math.max(x - around.x, 0), Math.max(y - around.y, 0)];
    const right = Math.min(x + width - around.x, around.width);
    const bottom = Math.min(y + height - around.y, around.height);
    if (right - left < 1 || bottom - top < 1)
      throw new Error("That part is not in view. Scroll to it with computer_scroll");
    return {
      ...{ x: left / around.width, y: top / around.height },
      ...{ width: (right - left) / around.width, height: (bottom - top) / around.height },
    };
  };
  const clickAt = async (window: string, at: Place) => {
    const seen = pictured.get(window);
    if (!seen) throw new Error("`at` is a place in the picture of a window: take one with computer_screenshot first");
    const now = (await windows({})).find(({ id }) => id === window)?.bounds;
    if (now?.width !== seen.bounds.width || now.height !== seen.bounds.height)
      throw new Error("The window is not as it was in its picture. Take another one");
    return act("mouse_click", { window_id: window, window_xy: placeIn(seen, at) });
  };
  /** One go for steps whose refs are known. What is only called by its name is looked for when it is its turn. */
  const doneOf = async (steps: Step[], inIt: { app: string; window_id: string | undefined }): Promise<Result[]> => {
    const until = Date.now() + STEPS_MS;
    const results: Result[] = [];
    while (results.length < steps.length) {
      const [first, ...others] = steps.slice(results.length) as [Step, ...Step[]];
      try {
        const place = { app: inIt.app, window: inIt.window_id };
        const ref = first.ref ?? (first.name === undefined ? undefined : await pick(first.name, useOf(first), place));
        const to = others.findIndex((one) => one.ref === undefined && one.name !== undefined);
        const part = [{ ...first, ref }, ...others.slice(0, to < 0 ? undefined : to)];
        const entries = part.map((one) => entryOf(one, inIt));
        if (part.at(-1)!.do !== "wait") entries.push({ command: "wait", args: { ms: SETTLE_MS } });
        const typed = (one: Step | undefined) => one !== undefined && (one.do === "type" || one.do === "replace");
        const before: (string | undefined)[] = [];
        for (const one of part) before.push(one.do === "type" ? await valueOf(fields, one.ref!) : undefined);
        const said = await computer.run(user, {
          command: "batch",
          args: {
            commands_json: JSON.stringify(entries),
            stop_on_error: true,
            timeout_ms: Math.max(until - Date.now(), 1),
          },
          ...{ acts: true, many: true, ms: STEPS_MS + 5000, keysTo: inIt.window_id },
        });
        const came = ((said ?? {}) as { results?: Result[] }).results?.slice(0, part.length) ?? [];
        const at = came.findIndex(({ ok }) => !ok);
        const one = part[at];
        if (!typed(one) || !isUnproven(JSON.stringify(came[at]!.error))) {
          results.push(...came);
          if (at >= 0 || came.length < part.length) break;
          continue;
        }
        results.push(...came.slice(0, at));
        const writing = { ref: one!.ref!, text: one!.text!, replace: one!.do === "replace", before: before[at] };
        results.push({ ok: true, data: { words: await madeSure(fields, writing) } });
      } catch (error) {
        const { message } = error as Error;
        // The agent has to hear what was done before.
        if (results.length === 0 && first.name === undefined) throw error;
        if (message === STOPPED) throw error;
        results.push({ ok: false, error: message });
        break;
      }
    }
    return results;
  };
  return [
    define({
      name: "computer_windows",
      title: "List windows",
      description: "The windows of the apps that are open.",
      reads: true,
      input: z.object({ app: app.optional() }),
      run: async (args) => windowsOf(await windows(args, { titled: true })),
    }),
    define({
      name: "computer_look",
      title: "Look at a window",
      description:
        "What is in a window, as lines: ref, role, name, value and state of each thing. A ref stays good as long as its " +
        "thing is there. Say which app or window.",
      reads: true,
      input: z.object({
        ...where,
        inside: ref.optional().describe("Only what is in this ref: for a part that was left out"),
        part: z
          .enum(["window", "menubar", "menu", "sheet", "popover", "alert"])
          .default("window")
          .describe("Another surface of the app, such as a menu that is open"),
        depth: z.number().int().min(1).max(50).default(20),
        outline: z
          .boolean()
          .default(false)
          .describe("Only the large parts, each with a ref for `inside`: quick, for a window with very much in it"),
      }),
      run: ({ app, window, inside, part, depth, outline }) =>
        which({ app }, () =>
          see(
            {
              ...(inside === undefined ? { app, window_id: window, surface: part } : { root: inside }),
              ...(!outline && { max_depth: depth }),
            },
            inside === undefined && part === "window" ? { sees: { app, window_id: window } } : {},
            outline,
          ),
        ),
    }),
    define({
      name: "computer_find",
      title: "Find in a window",
      description:
        "Finds things in a window by their text or role, with their refs. Shorter than all of a window. Not needed before a " +
        "click, or to type or select: these take a `name`.",
      reads: true,
      input: z.object({
        ...where,
        text: z.string().optional().describe("In its name, value or description"),
        role: z.string().optional().describe("Such as button, textfield, checkbox, link"),
      }),
      run: async ({ app, window, text, role }) => {
        const sees = { app, window_id: window };
        const { matches, isAll } = await which({ app }, () =>
          search((command, args) => look(command, args, { sees }), sees, { text, role }, known.slow),
        );
        const part = isAll ? [] : [PARTLY];
        if (matches.length === 0) return ["Nothing like that is in the window", ...part].join("\n");
        return short([...matches.map((one) => lineOf(one)), ...part].join("\n"));
      },
    }),
    define({
      name: "computer_screenshot",
      title: "Take a picture of a window",
      description:
        "A picture of a window, only for how it looks or what is drawn in it. It costs much more than computer_look, " +
        "computer_find and what a click says by itself, so not to see whether something worked. With `inside` only that " +
        "part. A place in a picture of all of it is for computer_click.",
      reads: true,
      input: z.object({ ...where, inside: ref.optional().describe("Only this part, such as one image or a card") }),
      run: async ({ app, window: given, inside }) => {
        const window = given ?? (inside === undefined ? undefined : computer.windowOf(inside));
        const folder = mkdtempSync(join(tmpdir(), "veynode-screen-"));
        try {
          const path = join(folder, "window.png");
          const open = await windows({ app });
          // Of several the agent has to say which. The one in front would be a guess.
          const one =
            window === undefined ? (open.length === 1 ? open[0] : undefined) : open.find(({ id }) => id === window);
          const sees = one ? { window_id: one.id } : { app, window_id: window };
          await look("screenshot", { ...sees, output_path: path }, { sees });
          const part = inside !== undefined && one?.bounds ? await partOf(inside, one.bounds) : undefined;
          const picture = await smallPicture(path, MOST_PIXELS, part);
          const image = { type: "image" as const, ...picture };
          if (part)
            return [image, { type: "text", text: `Only that part of the window ${one!.id}. For a click use its ref` }];
          // Not of the file: a window has its shadow around it there.
          const size = await sizeOf(picture.data);
          if (!one?.bounds) return [image];
          pictured.set(one.id, { picture: size, bounds: one.bounds });
          return [
            image,
            { type: "text", text: `The window ${one.id}, ${size.width} x ${size.height} px in this picture` },
          ];
        } finally {
          tidyAway(folder);
        }
      },
    }),
    define({
      name: "computer_wait",
      title: "Wait",
      description:
        "Waits for a text to show in an app, for a thing that can be used or has a value, for a window, a menu or the " +
        "like, or only for some time. After a click computer_do waits better: it misses nothing in between.",
      reads: true,
      input: z.object({
        app: app.optional(),
        window: where.window.describe("With `text` or `opens`, where the app has several windows"),
        text: z.string().optional().describe("Until this shows in the app"),
        ref: ref.optional().describe("Until this can be clicked, or has the `value`"),
        value: z.string().optional(),
        title: z.string().optional().describe("Until a window with this in its title is open"),
        opens: z.enum(["menu", "sheet", "popover", "alert"]).optional().describe("Until the app has one open"),
        still: z
          .boolean()
          .optional()
          .describe(
            "Until nothing changes in the app or `window` any more: for a page that loads, and not some seconds",
          ),
        seconds: z.number().min(0.1).max(40).default(10).describe("How long at most"),
      }),
      run: async ({ app, window: window_id, text, ref, value, title, opens, still, seconds }) => {
        if (value !== undefined && ref === undefined) throw new Error("Say which `ref` is to have the `value`");
        const ms = Math.round(seconds * 1000);
        const all = [
          ...(text === undefined ? [] : [{ app, window_id, text }]),
          ...(ref === undefined
            ? []
            : [
                {
                  element: ref,
                  ...(value === undefined ? { predicate: "actionable" } : { predicate: "value", value }),
                },
              ]),
          ...(title === undefined ? [] : [{ app, window: title }]),
          ...(opens === undefined ? [] : [{ app, window_id, surface: opens }]),
        ];
        if (all.length + (still ? 1 : 0) > 1)
          throw new Error("Wait for one thing at a time: `text`, `ref`, `title`, `opens` or `still`");
        if (still) {
          if (app === undefined && window_id === undefined) throw new Error("Say which `app` or `window`");
          return await settled({ app, window_id }, ms);
        }
        await look("wait", all[0] ? { ...all[0], timeout: ms } : { ms }, { ms: ms + 10_000 });
        return all[0] ? "It is there" : "Waited";
      },
    }),
    define({
      name: "computer_click",
      title: "Click",
      description:
        "Clicks something, in the background: a ref, what is called like `name`, or where computer_look has none for it, " +
        "such as in a drawing, a place. It scrolls there, and says which windows it opened and what is different in one you " +
        "have looked at: no other look and no picture is needed then.",
      reads: false,
      input: z.object({
        ref: ref.optional(),
        name: called.describe(NAME),
        ...where,
        at: z
          .object({ x: z.number().min(0), y: z.number().min(0) })
          .optional()
          .describe("Without a ref: a place in the last picture of that window, in its px"),
        button: z.enum(["left", "right"]).default("left").describe("right only with a ref or a name"),
        doing,
      }),
      run: async ({ ref, name, app, window, at, button }) => {
        if (at !== undefined) {
          if (ref !== undefined || name !== undefined || window === undefined)
            throw new Error("Say `ref`, `name`, or `window` and `at`");
          if (button === "right") throw new Error("A right click needs a `ref`: it does not work at a place");
          return await andLook(window, () => clickAt(window, at));
        }
        const it = await target({ ref, name, app, window }, "click");
        const how = button === "right" ? "right_click" : "click";
        return await andLook(computer.windowOf(it), () => click(how, { ref_id: it }), computer.appOf(it));
      },
    }),
    define({
      name: "computer_do",
      title: "Do several steps",
      description:
        "Does steps you already know in one window, one after the other, such as filling in a form and saving it. It " +
        "stops at the first that fails, and says what is in the window then, or in the one it opened, with new refs. Let a wait follow what " +
        "takes time. Things may be given by `name` too. Not for what the person has to allow first, such as sending or buying: do that by itself.",
      reads: false,
      input: z.object({ app, window: where.window, steps: z.array(step).min(1).max(20), doing }),
      run: async ({ app, window: window_id, steps }) => {
        const inIt = { app, window_id };
        // What is wrong with one of them is said before any is done.
        for (const one of steps) entryOf({ ...one, ref: one.ref ?? one.name }, inIt);
        const results = await doneOf(steps, inIt);
        const { text, isDone, opened } = stepsOf({ results }, steps);
        const seen = await see(opened === undefined ? { app, window_id } : { window_id: opened }).catch(
          (error: Error) => `The window cannot be read now: ${error.message}`,
        );
        const all = `${text}\n\n${seen}`;
        if (!isDone) throw new Error(all);
        return all;
      },
    }),
    define({
      name: "computer_go",
      title: "Open an address in a browser",
      description:
        "Opens an address as a tab of a browser that the person uses, and says what is on it once it has loaded. The " +
        "browser comes to the front for a moment, so only when open_page with `yours` cannot do it. For the next page use the links " +
        "in the tab you have, or this with `instead_of`, and never open a window for each page with a command.",
      reads: false,
      input: z.object({
        app: app.describe("The browser, as in computer_windows"),
        address: z.string().min(1).max(4000),
        instead_of: ref
          .optional()
          .describe("The Close button of the tab you opened before and are done with. Never of one of the person's"),
      }),
      run: async ({ app, address, instead_of }) => {
        const before = await windows({ app }, { titled: true });
        await computer.openPage(user, app, address);
        const closed = instead_of === undefined ? undefined : await click("click", { ref_id: instead_of });
        const { all, id } = await opened(app, before);
        const other = closed && `The other tab: ${closed}`;
        if (id === undefined)
          return ["It is open as a tab in one of these", other, windowsOf(all)].filter(Boolean).join("\n");
        const seen = await see({ window_id: id }).catch(
          (error: Error) => `The window cannot be read now: ${error.message}`,
        );
        return [`It is open as a tab in the window ${id}`, other, "", seen]
          .filter((line) => line !== undefined)
          .join("\n");
      },
    }),
    define({
      name: "computer_type",
      title: "Type",
      description:
        "Puts text into a field, where its cursor is. It reads the field afterwards, and tries another way when the text " +
        "is not there: Done means that it is.",
      reads: false,
      input: z.object({
        ref: ref.optional(),
        name: called.describe(NAME),
        ...where,
        text: z.string(),
        replace: z.boolean().default(false).describe("In place of what is there"),
        doing,
      }),
      run: async ({ text, replace, ...given }) => {
        const it = await target(given, "type");
        return await andLook(computer.windowOf(it), () => write(it, text, replace), computer.appOf(it));
      },
    }),
    define({
      name: "computer_press",
      title: "Press keys",
      description:
        "Presses a key or a combination in an app: return, escape, tab, down, shift+tab, cmd+s. One with cmd, ctrl or alt " +
        "only reaches the app in front. In another one click the menu's item instead: computer_look with `part` menubar.",
      reads: false,
      input: z.object({
        app,
        window: where.window.describe("Of a browser: nothing is pressed when the keys would go to another one"),
        keys: z.string().min(1),
        doing,
      }),
      run: ({ app, window, keys }) =>
        andLook(window, () => act("press", { app, combo: keys }, { keysTo: window }), app),
    }),
    define({
      name: "computer_select",
      title: "Choose an option",
      description: "Chooses an option of a list or a drop-down, by its name.",
      reads: false,
      input: z.object({ ref: ref.optional(), name: called.describe(NAME), ...where, option: z.string(), doing }),
      run: async ({ option, ...given }) => {
        const it = await target(given, "select");
        return await andLook(
          computer.windowOf(it),
          () => click("select", { ref_id: it, value: option }),
          computer.appOf(it),
        );
      },
    }),
    define({
      name: "computer_scroll",
      title: "Scroll",
      description: "Scrolls a part of a window.",
      reads: false,
      input: z.object({
        ref,
        direction: z.enum(["up", "down", "left", "right"]).default("down"),
        amount: z.number().int().min(1).max(50).default(3),
      }),
      run: ({ ref, direction, amount }) => act("scroll", { ref_id: ref, direction, amount }),
    }),
    define({
      name: "computer_open_app",
      title: "Open an app",
      description: "Opens an app. The person is asked first.",
      reads: false,
      input: z.object({ app }),
      run: ({ app }) => act("launch", { app }, { needs: opening(app, at) }),
    }),
    define({
      name: "computer_close_app",
      title: "Close an app",
      description:
        "Closes an app as its menu does: one with something unsaved asks, and stays open. The person is asked first.",
      reads: false,
      destroys: true,
      input: z.object({ app }),
      run: ({ app }) => act("close_app", { app }, { needs: closing(app, at) }),
    }),
    define({
      name: "computer_window",
      title: "Arrange a window",
      description: "Makes a window another size, moves it, or minimizes, maximizes or restores it.",
      reads: false,
      input: z.object({
        window: z.string().describe("The id of a window, from computer_windows"),
        action: z.enum(["resize", "move", "minimize", "maximize", "restore"]),
        width: z.number().min(1).optional().describe("For resize, with height"),
        height: z.number().min(1).optional(),
        x: z.number().optional().describe("For move, with y: where its upper left corner is to be on the screen"),
        y: z.number().optional(),
      }),
      run: ({ window: window_id, action, width, height, x, y }) => {
        if (action === "resize") {
          if (width === undefined || height === undefined) throw new Error("resize needs `width` and `height`");
          return act("resize_window", { window_id, width, height });
        }
        if (action === "move") {
          if (x === undefined || y === undefined) throw new Error("move needs `x` and `y`");
          return act("move_window", { window_id, x, y });
        }
        return act(action, { window_id });
      },
    }),
    define({
      name: "computer_clipboard",
      title: "Use the clipboard",
      description:
        "Reads the text on the clipboard. With `text` it puts that there, in place " +
        "of what the person has copied: only when they want it there, for computer_type needs no clipboard. They are " +
        "asked first for both.",
      reads: false,
      input: z.object({ text: z.string().min(1).max(MOST_TEXT).optional() }),
      run: async ({ text }) => {
        if (text !== undefined) return act("clipboard_set", { text }, { real: true, needs: copying(at) });
        return copiedOf(await computer.run(user, { command: "clipboard_get", args: {}, needs: pasting(at) }));
      },
    }),
    define({
      name: "computer_mouse",
      title: "Use the real mouse",
      description:
        "Moves the person's own mouse, for what does not work in the background: a double click, a drag, resting on " +
        "something, or a click that computer_click could not do. It waits until they rest, brings the window to the front, " +
        "and gives them back what they had there. The person is asked first.",
      reads: false,
      input: z.object({
        action: z.enum(["click", "double_click", "hover", "drag"]),
        ref,
        to: ref.optional().describe("Where a drag ends"),
      }),
      run: ({ action, ref, to }) => {
        if (action === "drag" && to === undefined) throw new Error("A drag needs `to`");
        return act(action, action === "drag" ? { from: ref, to } : { ref_id: ref }, {
          ...{ real: true, inFront: true, needs: mouse(at) },
        });
      },
    }),
  ];
}

/** The field a secret goes into, which has to hide it. What it is called is what its app says, not the agent. */
export async function secretField(computer: Computer, user: ComputerUser, ref: string): Promise<SecretTarget> {
  const find = async () => {
    const said = await computer.run(user, { command: "snapshot", args: { root: ref, compact: true } });
    const { app = "", window, tree } = said as { app?: string; window?: { title?: string }; tree?: Node };
    if (!tree?.states?.includes("secure"))
      throw new Error("This is not a field that hides what is in it. If the secret belongs there, use hand_over");
    return { kind: "field" as const, app, window: window?.title ?? "", field: tree.name || tree.description || "" };
  };
  const place = await find();
  return {
    place,
    put: async (secret) => {
      if (!Bun.deepEquals(await find(), place)) throw new Error("The field is not the one it was");
      // Without `acts`: it is the person who does this, whatever else waits for their answer.
      await computer.run(user, { command: "set_value", args: { ref_id: ref, value: secret } });
      return `It is in the field${place.field && ` ${place.field}`} of ${place.app}`;
    },
  };
}

/**
 * What agent-desktop says of a window as JSON, in a line for each thing: a quarter of the length. `refs`: for who
 * is to use it with these tools.
 */
export const treeOf = (said: unknown, refs = true): string => short(linesOf(said, refs));

const TOO_MUCH =
  "(There is more in it than can be read at once, so these are only its large parts. Use computer_find, or " +
  "computer_look with one of them as `inside`)";

const PARTLY =
  "(Only a part of the window was searched, for there is very much in it. `inside` of computer_look reads another)";

/** The list of the apps and the camera of the system are busy for a moment now and then. */
const isHiccup = (error: unknown): boolean => /inventory timed out|timed out draining/.test((error as Error).message);

function linesOf(said: unknown, refs = true): string {
  const { app, tree, complete } = said as { app?: string; tree?: Node; complete?: boolean };
  const lines: string[] = [];
  const add = (node: Node, depth: number) => {
    const { ref_id, name, description, value, children_count, children = [] } = node;
    // One that says nothing of itself is only around others.
    const isBare = !ref_id && !name && !description && (value === undefined || value === null || value === "");
    if (!isBare || (children_count !== undefined && children.length === 0))
      lines.push("  ".repeat(depth) + lineOf(node, refs));
    for (const child of children) add(child, isBare ? depth : depth + 1);
  };
  if (tree) add(tree, 0);
  if (complete === false) lines.push("(Not all of it could be read)");
  return [...(app ? [app] : []), ...lines].join("\n");
}

type Window = {
  id: string;
  app_name: string;
  title?: string;
  is_focused?: boolean;
  minimized?: boolean;
  bounds?: Box;
};
type Place = { x: number; y: number };
type Box = Size & Partial<Place>;

/** agent-desktop has scrolled as far as the app lets a screen reader, and it is still not seen. */
const isOutOfSight = (error: unknown) =>
  error instanceof Error && error.message.includes("live offscreen state") && error.message.includes('"not_delivered"');

/** Where to scroll so that something comes into a window. Undefined: it is in it already, or nobody knows. */
function directionTo(its: Partial<Box>, around: Box): "up" | "down" | "left" | "right" | undefined {
  const { x, y, width = 0, height = 0 } = its;
  if (x === undefined || y === undefined || around.x === undefined || around.y === undefined) return undefined;
  if (y + height / 2 > around.y + around.height) return "down";
  if (y + height / 2 < around.y) return "up";
  if (x + width / 2 > around.x + around.width) return "right";
  return x + width / 2 < around.x ? "left" : undefined;
}

/** How large a picture is that the agent gets. */
async function sizeOf(data: string): Promise<Size> {
  const { width, height } = await new Bun.Image(Buffer.from(data, "base64")).metadata();
  return { width, height };
}

/** Where in a window a place of its picture is, as agent-desktop takes it. */
function placeIn({ picture, bounds }: Pictured, { x, y }: Place): string {
  if (x >= picture.width || y >= picture.height)
    throw new Error(`The picture is only ${picture.width} x ${picture.height} px`);
  const [across, down] = [bounds.width / picture.width, bounds.height / picture.height];
  // With something around the window in it, such as a shadow, the click would go beside what the agent sees.
  if (Math.abs(across / down - 1) > 0.03) throw new Error("The picture does not fit the window. Click a ref instead");
  return `${Math.floor(x * across)},${Math.floor(y * down)}`;
}

function copiedOf(said: unknown): string {
  const { text, found } = (said ?? {}) as { text?: unknown; found?: boolean };
  if (text === "" || found === false) return "There is no text on the clipboard";
  if (typeof text !== "string") throw new Error("What is on the clipboard could not be read as text");
  return text.length <= MOST_TEXT ? text : `${beginning(text, MOST_TEXT)}\n(Cut off here)`;
}

function windowsOf(windows: Window[]): string {
  if (windows.length === 0) return "No windows";
  return short(
    windows
      .map(({ id, app_name, title, is_focused, minimized }) =>
        [id, app_name, JSON.stringify(title ?? ""), is_focused && "[in front]", minimized && "[minimized]"]
          .filter(Boolean)
          .join(" "),
      )
      .join("\n"),
  );
}

/** What came of each step: agent-desktop says that all went well when one of them did not. */
type Result = { ok: boolean; data?: unknown; error?: unknown };
/** What a step does something with, by its name. */
const useOf = ({ do: what }: Step): Use =>
  what === "type" || what === "replace" ? "type" : what === "select" ? "select" : "click";

function stepsOf(said: unknown, steps: Step[]): { text: string; isDone: boolean; opened: string | undefined } {
  const { results = [] } = (said ?? {}) as { results?: Result[] };
  const lines = steps.map(({ do: what }, i) => {
    const one = results[i];
    const came = !one
      ? "Not done"
      : one.ok
        ? what === "wait"
          ? "Done"
          : outcomeOf(one.data)
        : typeof one.error === "string"
          ? one.error
          : explained(JSON.stringify(one.error));
    return `${i + 1}. ${what}: ${came}`;
  });
  const events = results.map(({ data }) => (data as { event?: { kind?: string; window_id?: string } } | null)?.event);
  const opened = events.findLast((event) => event?.kind === "window_opened")?.window_id;
  return { text: lines.join("\n"), isDone: steps.every((_, i) => results[i]?.ok), opened };
}

/** Whether it was done, as far as agent-desktop could see. */
function outcomeOf(said: unknown): string {
  const { disposition, words, surfaces } = (said ?? {}) as {
    disposition?: { delivery?: string };
    words?: string;
    surfaces?: unknown;
  };
  if (words !== undefined) return words;
  const did =
    disposition?.delivery === "delivered_verified" ? "Done" : `Sent (${disposition?.delivery ?? "not verified"})`;
  const opened = Array.isArray(surfaces) ? surfaces.flatMap(surfaceOf) : [];
  return opened.length === 0
    ? did
    : `${did}. Open now: ${opened.join(", ")}. computer_look with that as \`part\` reads it`;
}

/** A menu, a sheet or an alert that is over the window. */
function surfaceOf(one: unknown): string[] {
  const { kind, type, role, title, name } = (one ?? {}) as Record<string, unknown>;
  const what = [kind, type, role].find((word) => typeof word === "string");
  const called = [title, name].find((word) => typeof word === "string" && word !== "");
  return what === undefined ? [] : [`${String(what)}${called === undefined ? "" : ` ${JSON.stringify(called)}`}`];
}

const short = (text: string): string =>
  text.length <= MOST_TEXT
    ? text
    : `${beginning(text, MOST_TEXT)}\n(Cut off here. Use computer_find, or computer_look with \`inside\`)`;
