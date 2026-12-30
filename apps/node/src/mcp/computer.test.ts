import { afterEach, beforeEach, expect, jest, test } from "bun:test";
import type { ComputerPermission, ComputerUse } from "@veynode/protocol";
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { Computer, type OwnUser } from "./computer";
import { computerTools, knownNothing, secretField, treeOf } from "./computer-tools";
import { ForOthers } from "./for-others";
import type { OtherComputer } from "./other-computer";
import { Screens } from "./screens";
import { runTool } from "./tool";

/** Answers as agent-desktop does, with what it was asked. In `denied` is what macOS does not allow. */
const PROGRAM = `#!${process.execPath}
const { appendFileSync, copyFileSync, existsSync, readFileSync, rmSync, writeFileSync } = require("node:fs");
if (process.argv[2] === "session") {
  const kept = __dirname + "/sessions";
  if (process.argv[3] === "start") appendFileSync(kept, "kept");
  const session = { session_id: "s1", name: "veynode", ended_at: null };
  const sessions = existsSync(kept) ? [{ session_id: "s0", name: "other" }, session] : [];
  console.log(JSON.stringify({ ok: true, data: process.argv[3] === "start" ? session : { sessions } }));
  process.exit();
}
const state = (name) => ({ state: existsSync(__dirname + "/denied-" + name) ? "denied" : "granted" });
const say = (id, result) => console.log(JSON.stringify({ jsonrpc: "2.0", id, result }));
require("node:readline").createInterface({ input: process.stdin }).on("line", (line) => {
  const { id, method, params } = JSON.parse(line);
  if (id === undefined) return;
  if (method === "initialize")
    return say(id, { protocolVersion: params.protocolVersion, capabilities: { tools: {} }, serverInfo: { name: "fake", version: "1" } });
  if (method !== "tools/call") return console.log(JSON.stringify({ jsonrpc: "2.0", id, error: { code: -32601, message: "No" } }));
  const { name, arguments: args } = params;
  // What a test has it say, one after the other, and the last again and again.
  const script = __dirname + "/say-" + name.replace("desktop_", "");
  if (existsSync(script)) {
    const [now, ...then] = JSON.parse(readFileSync(script, "utf8"));
    if (then.length > 0) writeFileSync(script, JSON.stringify(then));
    appendFileSync(__dirname + "/calls", name.replace("desktop_", "") + " " + JSON.stringify(args) + "\\n");
    return say(id, { content: [{ type: "text", text: JSON.stringify(now) }] });
  }
  if (name === "desktop_clipboard_set")
    writeFileSync(__dirname + "/copied", args.text + (process.argv.includes("--headed") ? " --headed" : ""));
  if (name === "desktop_screenshot") copyFileSync(__dirname + "/picture.png", args.output_path);
  if (name === "desktop_mouse_click") appendFileSync(__dirname + "/clicked", args.window_id + " " + args.window_xy + "\\n");
  if (name === "desktop_set_value") appendFileSync(__dirname + "/set", args.value);
  if (name.startsWith("desktop_cursor_overlay_") || name === "desktop_click" || name === "desktop_scroll_to")
    appendFileSync(__dirname + "/screen", [name.split("_").at(-1), args.label, args.accent, name === "desktop_scroll_to" && args.ref_id].filter(Boolean).join(" ") + "\\n");
  if (name === "desktop_batch") {
    const entries = JSON.parse(args.commands_json);
    appendFileSync(__dirname + "/batch", args.commands_json);
    // What is typed there is where the browser is from then on.
    for (const { command, args } of entries) if (command === "set-value") writeFileSync(__dirname + "/address", args.value);
    if (entries[0].args.ref_id === "@s1:e9") return;
    const bad = entries.findIndex(({ args }) => args.ref_id === "@s1:e8");
    const results = entries.slice(0, bad < 0 ? undefined : bad + 1).map((_, i) =>
      i === bad ? { ok: false, error: { code: "STALE_REF" } } : { ok: true, data: { disposition: { delivery: "delivered_verified" } } });
    return say(id, { content: [{ type: "text", text: JSON.stringify({ ok: true, data: { results } }) }] });
  }
  // This one is seen only after it was scrolled to twice.
  const low = __dirname + "/low";
  if (existsSync(low) && args.ref_id === "@s2:e1") {
    const y = Number(readFileSync(low, "utf8"));
    const say_ = (one) => say(id, { content: [{ type: "text", text: JSON.stringify(one) }] });
    if (name === "desktop_get") return say_({ ok: true, data: { value: { x: 10, y, width: 50, height: 20 } } });
    if (name === "desktop_scroll") {
      writeFileSync(low, String(existsSync(__dirname + "/stuck") ? y : y - 400));
      appendFileSync(__dirname + "/scrolled", args.direction + " ");
    }
    if (name === "desktop_click" && y > 600)
      return say_({ ok: false, error: { code: "ACTION_FAILED", message: "Target is not actionable: visible (live offscreen state is true)", disposition: { delivery: "not_delivered" } } });
  }
  // This one never ends by itself.
  if (args.ref_id === "@s1:e9") return;
  // These are not done in a short time: one is known not to be, the other not.
  const busy = { "@s1:e7": "not_delivered", "@s1:e8": "delivery_uncertain" }[args.ref_id];
  if (busy && args.timeout_ms)
    return say(id, { content: [{ type: "text", text: JSON.stringify({ ok: false, error: { code: "TIMEOUT", disposition: { delivery: busy } } }) }] });
  const asks = __dirname + "/asks";
  if (name === "desktop_snapshot" && existsSync(asks)) {
    writeFileSync(asks, readFileSync(asks, "utf8").slice(1));
    if (readFileSync(asks, "utf8") === "") rmSync(asks);
    const error = { code: "PERM_DENIED", disposition: { delivery: "not_delivered" } };
    return say(id, { content: [{ type: "text", text: JSON.stringify({ ok: false, error }) }] });
  }
  const data =
    name === "desktop_list_windows"
      ? existsSync(__dirname + "/windows") ? JSON.parse(readFileSync(__dirname + "/windows", "utf8")) : []
      : name === "desktop_list_displays"
      ? [{ id: "1", bounds: { x: 0, y: 0, width: 1500, height: 1000 } }, { id: "3", bounds: { x: 1500, y: -200, width: 2500, height: 1400 } }]
      : name === "desktop_clipboard_get"
      ? { format: "text", text: "copied" }
      : name === "desktop_get"
      ? { value: readFileSync(__dirname + "/address", "utf8") }
      : name === "desktop_snapshot"
      ? (args.window_id === "b1" && args.max_depth === 8) || !existsSync(__dirname + "/field")
        ? { window: { id: args.window_id }, tree: { children: [{ role: "textfield", ref_id: "@bar:e1", value: existsSync(__dirname + "/address") ? readFileSync(__dirname + "/address", "utf8") : "" }] } }
        : JSON.parse(readFileSync(__dirname + (args.skeleton ? "/outline" : "/field"), "utf8"))
      : name === "desktop_permissions"
      ? { accessibility: state("accessibility"), screen_recording: state("screen") }
      : { name, args, headed: process.argv.includes("--headed"), disposition: { delivery: name } };
  say(id, { content: [{ type: "text", text: JSON.stringify({ ok: true, data }) }] });
});
`;

let folder: string;
let computer: Computer;
let held: (acts: boolean) => string | undefined;
let closed: string[];
const kept = {
  isVeynode: (url: string) => new URL(url).port === "4480",
  closed: () => closed,
  windowPid: () => undefined,
};
let shown: (ComputerUse | null)[];
/** What the person was asked, and what they say. */
let asked: string[];
let answer: string | undefined;

const user = (sessionId: string): OwnUser => ({
  sessionId,
  pointer: sessionId === "a" ? { name: "Claude Code", color: "#d97757" } : { name: "Codex" },
  ask: (title) => {
    asked.push(title);
    return Promise.resolve(answer);
  },
});
const call = async (sessionId: string, name: string, args: Record<string, unknown> = {}) => {
  const { content, isError = false } = await runTool(computerTools(computer, user(sessionId)), name, args);
  return { text: content[0]?.type === "text" ? content[0].text : "", isError };
};
const click = (sessionId: string, ref = "@s1:e1") => call(sessionId, "computer_click", { ref });

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "veynode-computer-"));
  writeFileSync(join(folder, "agent-desktop"), PROGRAM, { mode: 0o700 });
  [held, closed, shown, asked, answer] = [() => undefined, [], [], [], "always"];
  computer = new Computer({
    program: join(folder, "agent-desktop"),
    isOn: () => true,
    held: (acts) => held(acts),
    kept,
    onChange: (using) => shown.push(using),
    patience: 0,
  });
});
afterEach(async () => {
  await computer.close();
  rmSync(folder, { recursive: true, force: true });
});

test("the person is asked once in a chat, and again after they pressed Stop", async () => {
  await Promise.all([click("a"), click("a"), call("a", "computer_windows")]);
  expect(asked).toEqual(["Use this computer"]);
  computer.stop("a");
  await click("a");
  expect(asked).toHaveLength(2);
});

test.skipIf(process.platform === "win32")(
  "its folder is closed to other accounts, else Linux has no clipboard",
  async () => {
    chmodSync(folder, 0o775);
    await call("a", "computer_clipboard", { text: "new" });
    expect(statSync(folder).mode & 0o777).toBe(0o755);
  },
);

test("an agent hears that nobody has answered yet, and waits on for the same answer", async () => {
  jest.useFakeTimers();
  try {
    const late = Promise.withResolvers<string>();
    const slow: OwnUser = { ...user("a"), ask: (title) => (asked.push(title), late.promise) };
    const windows = () => runTool(computerTools(computer, slow), "computer_windows", {});
    const first = windows();
    while (asked.length === 0) await new Promise((resolve) => setImmediate(resolve));
    await Promise.resolve();
    jest.advanceTimersByTime(45_000);
    expect(JSON.stringify(await first)).toContain("not answered yet");
    const second = windows();
    late.resolve("always");
    expect(await second).toEqual({ content: [{ type: "text", text: "No windows" }] });
    expect(asked).toHaveLength(1);
  } finally {
    jest.useRealTimers();
  }
});

test("a click is only done again when it is sure that it was not", async () => {
  expect(await click("a", "@s1:e7")).toEqual({ text: "Sent (desktop_click)", isError: false });
  expect(await click("a", "@s1:e8")).toMatchObject({ isError: true, text: expect.stringContaining("uncertain") });
});

test("what was declined is not asked again in the same turn", async () => {
  answer = "no";
  expect(await click("a")).toMatchObject({ isError: true });
  expect(await click("a")).toMatchObject({ isError: true });
  expect(asked).toHaveLength(1);
  computer.release("a");
  await click("a");
  expect(asked).toHaveLength(2);
  expect(shown).toEqual([]);
});

test("each app that is opened and the real mouse are asked for by themselves", async () => {
  await click("a");
  answer = "once";
  await call("a", "computer_open_app", { app: "Notes" });
  await call("a", "computer_open_app", { app: "Notes" });
  answer = "always";
  await call("a", "computer_mouse", { action: "hover", ref: "@s1:e1" });
  await call("a", "computer_mouse", { action: "hover", ref: "@s1:e1" });
  expect(asked).toEqual(["Use this computer", "Open Notes", "Open Notes", "Use the real mouse"]);
});

test("nobody is asked about apps while the person lets the agent do all, here and on another computer", async () => {
  const free: OwnUser = { ...user("a"), isBypassed: () => true };
  const tools = computerTools(computer, free);
  expect((await runTool(tools, "computer_open_app", { app: "Notes" })).isError).toBeFalsy();
  expect((await runTool(tools, "computer_clipboard", {})).isError).toBeFalsy();
  const { there } = fromMac();
  expect((await there("computer_open_app", { app: "Notes" }, free)).isError).toBe(false);
  expect(asked).toEqual([]);
});

/** Twice as fine as a window of 1400 x 700, and larger than a picture may be. */
async function drawWindow(): Promise<void> {
  const pixel = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";
  const png = new Bun.Image(Buffer.from(pixel, "base64")).resize(2800, 1400, { fit: "fill" }).png();
  await png.write(join(folder, "picture.png"));
}

test("a place in a picture is clicked where it is in the window, as long as that has not changed", async () => {
  const shows = (width: number, height: number) =>
    writeFileSync(join(folder, "windows"), JSON.stringify([{ id: "w1", app_name: "Maps", bounds: { width, height } }]));
  const at = (x: number, y: number) => call("a", "computer_click", { window: "w1", at: { x, y } });
  const tools = computerTools(computer, user("a"));
  const use = (name: string, args: object) => runTool(tools, name, { ...args });
  await drawWindow();
  shows(1400, 700);
  expect(await at(700, 350)).toMatchObject({ isError: true, text: expect.stringContaining("computer_screenshot") });
  const { content } = await use("computer_screenshot", { app: "Maps" });
  expect(content.at(-1)).toEqual({ type: "text", text: "The window w1, 1400 x 700 px in this picture" });
  await use("computer_click", { window: "w1", at: { x: 700, y: 350 } });
  expect(await use("computer_click", { window: "w1", at: { x: 1400, y: 0 } })).toMatchObject({ isError: true });
  shows(700, 350);
  expect(await use("computer_click", { window: "w1", at: { x: 700, y: 350 } })).toMatchObject({ isError: true });
  await use("computer_screenshot", { window: "w1" });
  await use("computer_click", { window: "w1", at: { x: 700, y: 350 } });
  // One with a shadow around it.
  shows(700, 300);
  await use("computer_screenshot", { window: "w1" });
  expect(await use("computer_click", { window: "w1", at: { x: 1, y: 1 } })).toMatchObject({ isError: true });
  expect(readFileSync(join(folder, "clicked"), "utf8")).toBe("w1 700,350\nw1 350,175\n");
});

test("what was copied is only read when the person lets the agent, and an app only closed then", async () => {
  await click("a");
  answer = "no";
  expect(await call("a", "computer_clipboard")).toMatchObject({ isError: true });
  expect(await call("a", "computer_close_app", { app: "Notes" })).toMatchObject({ isError: true });
  computer.release("a");
  answer = "once";
  expect(await call("a", "computer_clipboard")).toEqual({ text: "copied", isError: false });
  // Only the program with the real mouse may replace what the person has copied.
  expect((await call("a", "computer_clipboard", { text: "new" })).isError).toBe(false);
  expect(readFileSync(join(folder, "copied"), "utf8")).toBe("new --headed");
  expect(asked).toEqual([
    ...["Use this computer", "Read the clipboard", "Close Notes"],
    ...["Read the clipboard", "Write to the clipboard"],
  ]);
});

test("a secret goes only into a field that hides it, as long as that is the one the person was shown", async () => {
  const shows = (title: string, states: string[]) =>
    writeFileSync(
      join(folder, "field"),
      JSON.stringify({ app: "Shop", window: { title }, tree: { role: "textfield", name: "Password", states } }),
    );
  const find = () => secretField(computer, user("a"), "@s1:e1");
  const { signal } = new AbortController();
  shows("Sign in", ["focused"]);
  await expect(find()).rejects.toThrow("hand_over");
  shows("Sign in", ["secure"]);
  const { place, put } = await find();
  expect(place).toEqual({ kind: "field", app: "Shop", window: "Sign in", field: "Password" });
  shows("Forum", ["secure"]);
  await expect(put("made-up", signal)).rejects.toThrow("not the one");
  expect(existsSync(join(folder, "set"))).toBe(false);
  shows("Sign in", ["secure"]);
  held = (acts) => (acts ? "A question waits" : undefined);
  expect(await put("made-up", signal)).not.toContain("made-up");
  expect(readFileSync(join(folder, "set"), "utf8")).toBe("made-up");
});

test("chats work at the same time, but only one of them in an app until its turn ends", async () => {
  const looks = (app: string, id: string) => {
    writeFileSync(join(folder, "field"), JSON.stringify({ app, tree: { role: "button", ref_id: `@${id}:e1` } }));
    return call("a", "computer_look", { app });
  };
  await looks("Notes", "n1");
  await looks("Mail", "m1");
  const [first, second] = await Promise.all([click("a", "@n1:e1"), click("b", "@n1:e1")]);
  expect(first.isError).toBe(!second.isError);
  const [one, other] = first.isError ? ["b", "a"] : ["a", "b"];
  expect((first.isError ? first : second).text).toContain("Another chat uses Notes");
  expect(await click(other, "@m1:e1")).toMatchObject({ isError: false });
  // To look there disturbs nobody.
  expect(await call(other, "computer_look", { app: "Notes" })).toMatchObject({ isError: false });
  const steps = [{ do: "click", ref: "@m1:e1" }];
  expect((await call(one, "computer_do", { app: "Notes", steps })).text).toContain("Another chat uses Mail");
  expect(computer.using).toEqual({ sessionId: "a", others: ["b"] });
  computer.release(one);
  expect(await click(other, "@n1:e1")).toMatchObject({ isError: false });
  expect(computer.using).toEqual({ sessionId: other });
});

test("a fifth chat has to wait for one of the four", async () => {
  for (const id of ["a", "b", "c", "d"]) await click(id);
  expect((await click("e")).text).toContain("4 other chats use this computer");
  computer.release("c");
  expect(await click("e")).toMatchObject({ isError: false });
});

test("a window with more in it than an agent can read comes as its large parts", async () => {
  const text = { role: "statictext", name: "x".repeat(200) };
  writeFileSync(join(folder, "field"), JSON.stringify({ app: "Web", tree: { children: Array(200).fill(text) } }));
  const outline = { role: "scrollarea", ref_id: "@s1:e4", children_count: 200 };
  writeFileSync(join(folder, "outline"), JSON.stringify({ app: "Web", tree: outline }));
  const { text: said } = await call("a", "computer_look", { app: "Web" });
  expect(said).toStartWith("Web\n@s1:e4 scrollarea … 200 inside\n(There is more");
});

test("the one who clicks has a pointer in its colour, until its turn ends", async () => {
  const onScreen = () => readFileSync(join(folder, "screen"), "utf8").trim().split("\n");
  await call("a", "computer_windows");
  await Promise.all([click("a"), click("a")]);
  computer.release("a");
  await click("b");
  await computer.close();
  expect(onScreen()).toEqual(["enable #d97757", "click", "click", "disable", "enable #328cff", "click", "disable"]);
  // The next programs have the same refs.
  computer.release("b");
  await click("a");
  expect(readFileSync(join(folder, "sessions"), "utf8")).toBe("kept");
});

test("there is no pointer over another window that covers the one it is in", async () => {
  const box = (x: number) => ({ x, y: 0, width: 800, height: 600 });
  const front = { id: "w-0", app_name: "Mail", visible: true, is_focused: true, bounds: box(100) };
  const beside = { id: "w-1", app_name: "Notes", visible: true, bounds: box(900) };
  const under = { id: "w-2", app_name: "Maps", visible: true, bounds: box(0) };
  const away = { id: "w-3", app_name: "Music", visible: true, minimized: true, bounds: box(900) };
  writeFileSync(join(folder, "windows"), JSON.stringify([front, beside, under, away]));
  const press = (app: string) => computer.run(user("a"), { command: "press", args: { app }, acts: true });
  for (const app of ["Notes", "Maps", "Mail", "Music", "Notes"]) await press(app);
  // It is watched from here on: the next one there does not wait for a look at all windows.
  writeFileSync(join(folder, "windows"), JSON.stringify([{ ...beside, minimized: true }]));
  await press("Notes");
  await computer.close();
  const onScreen = readFileSync(join(folder, "screen"), "utf8").trim().split("\n");
  expect(onScreen).toEqual(["enable #d97757", "disable", "enable #d97757", "disable", "enable #d97757", "disable"]);
});

test("the one who only looks has a pointer too, on the frame of that window", async () => {
  const button = (ref_id: string, more = {}) => ({ role: "button", ref_id, ...more });
  const tree = {
    role: "window",
    children: [
      { role: "scrollarea", children: [button("@s1:e1")] },
      button("@s1:e2", { states: ["disabled"] }),
      { role: "toolbar", children: [button("@s1:e3")] },
    ],
  };
  writeFileSync(join(folder, "field"), JSON.stringify({ tree }));
  await call("a", "computer_look", { window: "w-1" });
  await click("a");
  await computer.close();
  expect(readFileSync(join(folder, "screen"), "utf8").trim().split("\n")).toEqual([
    "enable #d97757",
    "to @s1:e3",
    "click",
    "disable",
  ]);
});

test("the display is the one with most of the window that the agent is at, until its turn ends", async () => {
  const at = (id: string, app_name: string, x: number, more = {}) => ({
    id,
    app_name,
    visible: true,
    bounds: { x, y: 0, width: 800, height: 600 },
    ...more,
  });
  const windows = [
    at("w1", "Maps", 100),
    at("w2", "Notes", 1400),
    at("w3", "Mail", 100),
    at("w4", "Mail", 2000, { is_focused: true }),
    at("w5", "Music", 2000, { minimized: true }),
  ];
  writeFileSync(join(folder, "windows"), JSON.stringify(windows));
  expect(await computer.display()).toBeUndefined();
  const displays: (string | undefined)[] = [];
  for (const where of [{ window: "w1" }, { window: "w2" }, { app: "mail" }, { window: "w5" }]) {
    await call("a", "computer_look", where);
    displays.push(await computer.display());
  }
  expect(displays).toEqual(["1", "3", "3", undefined]);
  await call("a", "computer_look", { window: "w2" });
  // Another agent does not take the picture away from the first one.
  await call("b", "computer_look", { window: "w1" });
  expect(await computer.display()).toBe("3");
  computer.release("a");
  expect(await computer.display()).toBe("1");
});

test("an agent's window is what is watched, until it does what goes beyond it", async () => {
  const windows = [{ id: "w1", app_name: "Maps", visible: true, bounds: { x: 0, y: 0, width: 800, height: 600 } }];
  writeFileSync(join(folder, "windows"), JSON.stringify(windows));
  expect(await computer.windowOfAgent("a")).toBeUndefined();
  await call("a", "computer_look", { app: "maps" });
  expect(await computer.windowOfAgent("a")).toBe("w1");
  // The Dock and the like have no window.
  await call("a", "computer_look", { app: "Dock" });
  expect(await computer.windowOfAgent("a")).toBeUndefined();
});

test("several steps are done in one go, and the agent hears which was not and what is in the window then", async () => {
  writeFileSync(join(folder, "field"), JSON.stringify({ app: "Form", tree: { role: "button", name: "Save" } }));
  const steps = [
    { do: "replace", ref: "@s1:e1", text: "Ada" },
    { do: "click", ref: "@s1:e2" },
  ];
  const all = await call("a", "computer_do", { app: "Form", steps });
  expect(all).toEqual({ text: '1. replace: Done\n2. click: Done\n\nForm\nbutton "Save"', isError: false });
  expect(JSON.parse(readFileSync(join(folder, "batch"), "utf8"))).toEqual([
    { command: "set-value", args: { ref_id: "@s1:e1", value: "Ada" } },
    { command: "click", args: { ref_id: "@s1:e2", timeout_ms: 4000 } },
    { command: "wait", args: { ms: 300 } },
  ]);
  const stale = [{ do: "click", ref: "@s1:e8" }, ...steps];
  const some = await call("a", "computer_do", { app: "Form", steps: stale });
  expect(some.isError).toBe(true);
  expect(some.text).toStartWith('1. click: {"code":"STALE_REF"}\n2. replace: Not done\n3. click: Not done');
  expect(some.text).toContain('button "Save"');
});

test("steps that are on their way end when the person takes the screen", async () => {
  const running = call("a", "computer_do", { app: "Form", steps: [{ do: "click", ref: "@s1:e9" }] });
  while (!existsSync(join(folder, "batch"))) await new Promise((resolve) => setImmediate(resolve));
  held = () => "The person has the screen";
  expect(await running).toMatchObject({ isError: true, text: expect.stringContaining("Some of the steps were done") });
});

test("while the person decides an agent only looks, and not even that while they have the screen", async () => {
  await click("a");
  held = (acts) => (acts ? "A question waits" : undefined);
  expect(await click("a")).toMatchObject({ isError: true, text: expect.stringContaining("A question waits") });
  expect(await call("a", "computer_windows")).toMatchObject({ isError: false });
  held = () => "The person has the screen";
  expect(await call("a", "computer_windows")).toMatchObject({ isError: true });
});

test("Stop ends what runs", async () => {
  await click("a");
  const running = click("a", "@s1:e9");
  // It is on its way once the one after it is answered.
  await click("a");
  computer.stop("a");
  expect(await running).toEqual({ text: "The person stopped this", isError: true });
});

test("the screen stays an agent's while something of it still runs, however long ago the last one ended", async () => {
  jest.useFakeTimers();
  try {
    await click("a");
    const running = click("a", "@s1:e9");
    // It is on its way once the one after it is answered.
    await click("a");
    jest.advanceTimersByTime(60_000);
    expect(computer.using).toEqual({ sessionId: "a" });
    computer.stop("a");
    expect(await running).toEqual({ text: "The person stopped this", isError: true });
    await click("a");
    jest.advanceTimersByTime(60_000);
    expect(computer.using).toBeNull();
  } finally {
    jest.useRealTimers();
  }
});

test("without macOS's permission nobody is asked, and the agent is told what to do", async () => {
  writeFileSync(join(folder, "denied-accessibility"), "");
  expect((await click("a")).text).toContain("Accessibility is missing");
  expect(asked).toEqual([]);
  expect(shown).toEqual([{ sessionId: "a", missing: ["accessibility"] }]);
  expect(await computer.status()).toEqual({ available: true, missing: ["accessibility"] });
  rmSync(join(folder, "denied-accessibility"));
  expect(await click("a")).toMatchObject({ isError: false });
});

test("one card leads through all that macOS wants, and its yes holds for the chat", async () => {
  let missing: ComputerPermission[] = ["accessibility", "screen_recording"];
  const opened: ComputerPermission[][] = [];
  const open = (them: ComputerPermission[]) => void opened.push(them);
  computer = new Computer({
    ...{ program: join(folder, "agent-desktop"), isOn: () => true, held: () => undefined, kept, onChange: () => {} },
    system: { missing: () => Promise.resolve(missing), open, every: 1 },
  });
  const lines: string[] = [];
  const person: OwnUser = {
    ...user("a"),
    ask: async (title, _text, options, _signal, does) => {
      asked.push(title);
      await Promise.resolve();
      await does?.(({ line }) => {
        lines.push(line);
        missing = missing.slice(1);
      });
      return options[0]!.optionId;
    },
  };
  expect((await runTool(computerTools(computer, person), "computer_windows", {})).isError).toBeFalsy();
  expect(lines.slice(0, 2)).toEqual(["Step 1 of 2 · turn on Accessibility", "Step 2 of 2 · turn on Screen Recording"]);
  expect(opened).toEqual([["accessibility", "screen_recording"]]);
  expect(asked).toEqual(["Let agents use apps on this Mac"]);
});

test("a look waits while macOS asks the person about that one app", async () => {
  computer = new Computer({
    ...{ program: join(folder, "agent-desktop"), isOn: () => true, held: () => undefined, kept, onChange: () => {} },
    system: { missing: () => Promise.resolve([]), open: () => {}, every: 1 },
  });
  writeFileSync(join(folder, "asks"), "??");
  const look = await runTool(computerTools(computer, user("a")), "computer_look", { app: "Calculator" });
  expect(look.isError).toBeFalsy();
  expect(existsSync(join(folder, "asks"))).toBe(false);
});

test("Stop ends the wait for macOS, and what is allowed there later is no yes any more", async () => {
  const opened = Promise.withResolvers<void>();
  computer = new Computer({
    ...{ program: join(folder, "agent-desktop"), isOn: () => true, held: () => undefined, kept, onChange: () => {} },
    system: { missing: () => Promise.resolve(["accessibility"]), open: () => opened.resolve(), every: 1 },
  });
  const person: OwnUser = {
    ...user("a"),
    ask: async (_title, _text, options, _signal, does) => {
      await Promise.resolve();
      await does?.(() => {});
      return options[0]!.optionId;
    },
  };
  const windows = runTool(computerTools(computer, person), "computer_windows", {});
  await opened.promise;
  computer.stop("a");
  expect(await windows).toMatchObject({ isError: true });
  expect(computer.consentOf("a")?.allowed).toEqual([]);
});

/** The agents of a Mac, for which this computer is another one: Mini. */
function fromMac(patience = 0) {
  const stops: string[] = [];
  /** How the Mac is now: the line it calls by, and what keeps its agents from every screen. */
  const mac = {
    ...{ name: "Mac", line: "first", others: true },
    held: (_acts: boolean): string | undefined => undefined,
    /** What happens there while an answer from here is on its way. */
    meanwhile: () => {},
  };
  const start = () =>
    new ForOthers<string>({
      computer,
      onStopped: (line, sessionId) => stops.push(`${line} ${sessionId}`),
      onWork: () => {},
    });
  /** What this computer runs for it. */
  const mini = { forOthers: start(), restart: () => void (mini.forOthers = start()) };
  const other = {
    ...{ id: "mini", name: "Mini", said: "Mini", look: async () => undefined, global: () => undefined },
    run: async (params) => {
      const answer = await mini.forOthers.run(mac.line, params);
      mac.meanwhile();
      return answer;
    },
    release: (params) => mini.forOthers.release(params),
  } satisfies Partial<OtherComputer> as unknown as OtherComputer;
  const own = new Computer({ program: undefined, isOn: () => false, held: () => undefined, kept, onChange: () => {} });
  const screens = new Screens({
    ...{ own, name: () => mac.name, others: () => (mac.others ? [other] : []) },
    ...{ held: (acts) => mac.held(acts), patience },
  });
  const there = async (name: string, args: object = {}, asking = user("a")) => {
    const { content, isError = false } = await runTool(screens.tools(asking), name, { computer: "mini", ...args });
    return { text: content[0]?.type === "text" ? content[0].text : "", isError };
  };
  const clickThere = (ref = "@s1:e1", sessionId = "a") => there("computer_click", { ref }, user(sessionId));
  return { mini, screens, stops, mac, there, clickThere };
}
const stopped = { text: "The person stopped this", isError: true };

test("an agent on another computer uses this one by its rules, and the person is asked in its own chat", async () => {
  const { screens, there, clickThere } = fromMac();
  expect((await there("computer_list")).text).toStartWith(
    "Mac (this one, which has no apps that agents can use)\nMini",
  );
  expect((await Promise.all([clickThere(), clickThere()])).map(({ isError }) => isError)).toEqual([false, false]);
  answer = "once";
  await there("computer_open_app", { app: "Notes" });
  await there("computer_open_app", { app: "Notes" });
  await there("computer_close_app", { app: "Notes" });
  await there("computer_clipboard");
  expect(asked).toEqual([
    ...["Use Mini", "Open Notes on Mini", "Open Notes on Mini"],
    ...["Close Notes on Mini", "Read the clipboard on Mini"],
  ]);
  held = () => "The person has taken over the screen";
  expect(await clickThere()).toMatchObject({ isError: true, text: expect.stringContaining("taken over") });
  held = () => undefined;
  // One session at a time in an app, wherever it is.
  const steps = [{ do: "press", keys: "return" }];
  expect((await call("b", "computer_do", { app: "Notes", steps })).text).toContain("Another chat uses Notes");
  screens.release("a");
  answer = "always";
  expect(await click("b")).toMatchObject({ isError: false });
  computer.release("b");

  screens.stop("a");
  [asked, answer] = [[], "no"];
  expect(await clickThere()).toMatchObject({ isError: true, text: expect.stringContaining("did not allow") });
  await clickThere();
  expect(asked).toEqual(["Use Mini"]);
});

test("steps on another computer are not done again when the person takes its screen after them", async () => {
  const { there } = fromMac();
  writeFileSync(join(folder, "field"), JSON.stringify({ app: "Form" }));
  held = (acts) => (acts || !existsSync(join(folder, "batch")) ? undefined : "The person has taken over the screen");
  const said = await there("computer_do", { app: "Form", steps: [{ do: "click", ref: "@s1:e1" }] });
  expect(said.text).toContain("1. click: Done\n\nThe window cannot be read now: The person has taken over");
  expect(readFileSync(join(folder, "batch"), "utf8").match(/"click"/g)).toHaveLength(1);
});

test("an agent on another computer can click a place in the last picture it got from here", async () => {
  const { there } = fromMac();
  await drawWindow();
  const bounds = { width: 1400, height: 700 };
  writeFileSync(join(folder, "windows"), JSON.stringify([{ id: "w1", app_name: "Maps", bounds }]));
  await there("computer_screenshot", { window: "w1" });
  expect(await there("computer_click", { window: "w1", at: { x: 700, y: 350 } })).toMatchObject({ isError: false });
  expect(readFileSync(join(folder, "clicked"), "utf8")).toBe("w1 700,350\n");
});

test("Stop on this computer ends what an agent of another one does, which then has to ask again", async () => {
  const { mini, screens, stops, clickThere } = fromMac();
  await clickThere();
  const running = clickThere("@s1:e9");
  await clickThere();
  expect(mini.forOthers.stop("a")).toBe(true);
  expect(await running).toEqual(stopped);
  expect(stops).toEqual(["first a"]);
  screens.stop("a");
  expect(await clickThere()).toMatchObject({ isError: false });
  expect(asked).toEqual(["Use Mini", "Use Mini"]);
});

test("Stop on this computer holds when the other one could not hear it", async () => {
  const lost: Record<string, (mini: ReturnType<typeof fromMac>["mini"]) => void> = {
    "the line was dead, and this one noticed": ({ forOthers }) => forOthers.left("first"),
    "the line was dead, and it comes back before that": () => {},
    "this one started again": ({ restart }) => restart(),
  };
  for (const [how, happens] of Object.entries(lost)) {
    const { mini, mac, clickThere } = fromMac();
    asked = [];
    await clickThere();
    mini.forOthers.stop("a");
    happens(mini);
    mac.line = "second";
    // It comes with what the person allowed before.
    const first = await clickThere();
    if (first.isError) expect(first).toEqual(stopped);
    else expect(asked, how).toHaveLength(2);
    expect(await clickThere()).toMatchObject({ isError: false });
    expect(asked, how).toEqual(["Use Mini", "Use Mini"]);
    mini.forOthers.stop("a");
  }
});

test("a click that waits for the person's answer is not done when they press Stop instead", async () => {
  const { screens, there } = fromMac();
  const late = Promise.withResolvers<string>();
  const slow: OwnUser = { ...user("a"), ask: (title) => (asked.push(title), late.promise) };
  const waiting = there("computer_click", { ref: "@s1:e1" }, slow);
  while (asked.length === 0) await new Promise((resolve) => setImmediate(resolve));
  screens.stop("a");
  late.resolve("always");
  expect(await waiting).toEqual(stopped);
  expect(existsSync(join(folder, "screen"))).toBe(false);
});

test("nothing is asked after Stop, though this computer wanted it asked just before", async () => {
  const { screens, mac, clickThere } = fromMac();
  mac.meanwhile = () => screens.stop("a");
  expect(await clickThere()).toEqual(stopped);
  expect(asked).toEqual([]);
});

test("Stop where the agent is ends what still runs here when its turn is over", async () => {
  const { screens, clickThere } = fromMac();
  await clickThere();
  const running = clickThere("@s1:e9");
  await clickThere();
  screens.release("a");
  expect(computer.using).toBeNull();
  screens.stop("a");
  expect(await running).toEqual(stopped);
});

test("a call waits for the answer to the agent's own question, and what was allowed once is not lost", async () => {
  const { mac, there, clickThere } = fromMac();
  await clickThere();
  const late = Promise.withResolvers<string>();
  const slow: OwnUser = { ...user("a"), ask: (title) => (asked.push(title), late.promise) };
  const open = () => there("computer_open_app", { app: "Notes" }, slow);
  mac.held = () => (asked.length > 1 ? "A question waits" : undefined);
  const first = open();
  while (asked.length === 1) await new Promise((resolve) => setImmediate(resolve));
  const second = open();
  // It is asked for beside the first one.
  await clickThere();
  mac.held = () => undefined;
  held = () => "The person has taken over";
  late.resolve("once");
  expect((await Promise.all([first, second])).map(({ text }) => text)).toEqual([
    expect.stringContaining("taken over"),
    expect.stringContaining("taken over"),
  ]);
  held = () => undefined;
  expect(await open()).toMatchObject({ isError: false });
  expect(asked).toEqual(["Use Mini", "Open Notes on Mini"]);
});

test("what the person takes back while a call waits for another computer is asked again", async () => {
  const { screens, clickThere } = fromMac();
  await clickThere();
  const [use] = screens.allowedIn("a");
  expect(use).toMatchObject({ title: "Use Mini", about: "computer" });
  // Taken back while it is on its way.
  held = () => {
    screens.disallow("a", use!.id);
    return "The person has taken over";
  };
  expect((await clickThere()).text).toContain("taken over");
  held = () => undefined;
  [asked, answer] = [[], "no"];
  expect((await clickThere()).text).toContain("did not allow");
  expect(asked).toEqual(["Use Mini"]);
  expect(screens.allowedIn("a")).toEqual([]);
});

test("what was allowed on another computer is no more in the list once Veynode there has started again", async () => {
  const { mini, screens, clickThere } = fromMac();
  await clickThere();
  mini.restart();
  await clickThere();
  expect(asked).toEqual(["Use Mini", "Use Mini"]);
  const [use, ...others] = screens.allowedIn("a");
  expect(others).toEqual([]);
  screens.disallow("a", use!.id);
  await clickThere();
  expect(asked).toHaveLength(3);
});

test("what the person does or is asked where the agent is keeps it from the other screens too", async () => {
  const { mac, there, clickThere } = fromMac();
  await clickThere();
  mac.held = (acts) => (acts ? "A question waits" : undefined);
  expect(await clickThere()).toMatchObject({ isError: true, text: expect.stringContaining("A question") });
  expect(await there("computer_windows")).toMatchObject({ isError: false });
  mac.held = () => "The person has taken over";
  expect(await there("computer_windows")).toMatchObject({ isError: true });
});

test("a call that waits for this screen is not done once a question waits where the agent is", async () => {
  // It looks again once.
  const { mac, clickThere } = fromMac(100);
  await clickThere();
  const before = readFileSync(join(folder, "screen"), "utf8");
  // The person gives this screen back, and in the same moment is asked something there.
  held = () => {
    held = () => undefined;
    mac.held = () => "A question waits";
    return "The person has taken over";
  };
  expect(await clickThere()).toMatchObject({ isError: true, text: expect.stringContaining("A question") });
  expect(readFileSync(join(folder, "screen"), "utf8")).toBe(before);
});

test("a computer is known by the name it has now, and one that is gone is not taken for this one", async () => {
  const { mac, there, screens } = fromMac();
  const tools = screens.tools(user("a"));
  mac.name = "Studio";
  const windows = async (name: string) => {
    const { content } = await runTool(tools, "computer_windows", { computer: name });
    return JSON.stringify(content);
  };
  // The own one has none here.
  expect(await windows("Studio")).toContain("This computer has no apps");
  expect(await windows("Mac")).toContain("no computer called Mac: Studio, Mini");
  mac.others = false;
  expect(await there("computer_press", { app: "Notes", keys: "cmd+a" })).toMatchObject({
    isError: true,
    text: expect.stringContaining("no computer called mini"),
  });
});

test("an agent whose computer has gone gives this one up", async () => {
  const { mini, clickThere } = fromMac();
  await clickThere();
  const running = clickThere("@s1:e9");
  await clickThere();
  mini.forOthers.left("first");
  expect(await running).toEqual(stopped);
  expect(await click("b")).toMatchObject({ isError: false });
});

test("what macOS does not permit here is still shown when the agent's computer has gone", async () => {
  writeFileSync(join(folder, "denied-accessibility"), "");
  const { mini, clickThere } = fromMac();
  expect((await clickThere()).text).toContain("in Veynode on Mini");
  mini.forOthers.left("first");
  expect(computer.using).toEqual({ sessionId: "a", missing: ["accessibility"] });
});

/** A browser with one window, which shows this. */
function browse(address: string) {
  writeFileSync(join(folder, "address"), address);
  const bounds = { width: 1400, height: 700 };
  const window = { id: "b1", app_name: "Brave Browser", title: "Your accounts", is_focused: true, bounds };
  writeFileSync(join(folder, "windows"), JSON.stringify([window]));
  const tree = { role: "button", name: "Pay", ref_id: "@page:e1" };
  writeFileSync(join(folder, "field"), JSON.stringify({ app: "Brave Browser", window: { id: "b1" }, tree }));
}

test("a page of Veynode in a browser is only looked at, by whichever way", async () => {
  browse("localhost:4480/next");
  expect(await call("a", "computer_look", { app: "Brave Browser" })).toMatchObject({ isError: false });
  await drawWindow();
  const tools = computerTools(computer, user("a"));
  expect(await runTool(tools, "computer_screenshot", { window: "b1" })).not.toMatchObject({ isError: true });
  const press = { do: "press", keys: "return" };
  const ways: [string, object][] = [
    ["computer_click", { ref: "@page:e1" }],
    ["computer_click", { ref: "@long:e1" }],
    ["computer_click", { window: "b1", at: { x: 1, y: 1 } }],
    ["computer_type", { ref: "@page:e1", text: "yes" }],
    ["computer_press", { app: "Brave Browser", keys: "return" }],
    ["computer_mouse", { action: "drag", ref: "@page:e1", to: "@page:e1" }],
    ["computer_do", { app: "Brave Browser", steps: [press] }],
  ];
  const { there } = fromMac();
  for (const [name, args] of ways) {
    const said = await runTool(tools, name, { ...args });
    expect(JSON.stringify(said), name).toContain("only the person's to use");
    expect(await there(name, args, user("b")), name).toMatchObject({ isError: true });
  }
  expect(existsSync(join(folder, "batch"))).toBe(false);
  expect(await call("a", "computer_press", { app: "Veynode", keys: "return" })).toMatchObject({ isError: true });
  expect(await call("a", "computer_window", { window: "b1", action: "minimize" })).toMatchObject({ isError: false });
});

test("a site that is kept from agents is not seen in a browser either, and not named", async () => {
  browse("https://www.bank.example/accounts");
  closed = ["bank.example"];
  for (const name of ["computer_look", "computer_find", "computer_screenshot"]) {
    const said = await call("a", name, { app: "Brave Browser" });
    expect(said, name).toMatchObject({
      isError: true,
      text: expect.stringContaining("bank.example: The person keeps"),
    });
  }
  expect((await call("a", "computer_windows")).text).not.toContain("Your accounts");
  browse("news.example");
  expect(await call("a", "computer_look", { app: "Brave Browser" })).toMatchObject({ isError: false });
});

test("steps in a browser end where one has led to a page that is not for agents", async () => {
  browse("news.example");
  const steps = [
    { do: "replace", ref: "@page:e1", text: "localhost:4480" },
    { do: "wait", seconds: 0.1 },
    { do: "press", keys: "return" },
    { do: "click", ref: "@page:e1" },
  ];
  const { text, isError } = await call("a", "computer_do", { app: "Brave Browser", steps });
  expect(isError).toBe(true);
  expect(text).toStartWith("1. replace: Done\n2. wait: Done\n3. press: Veynode is only");
  expect(text).toContain("4. click: Not done");
  expect(readFileSync(join(folder, "batch"), "utf8")).not.toContain("press");
});

test("keys go only where they are sure to arrive, and are kept from a page of Veynode there alone", async () => {
  browse("news.example");
  const [front] = JSON.parse(readFileSync(join(folder, "windows"), "utf8")) as object[];
  const other = { ...front, id: "b2", title: "Checkout", is_focused: false };
  const have = (...windows: object[]) => writeFileSync(join(folder, "windows"), JSON.stringify(windows));
  const press = (window?: string) => call("a", "computer_press", { app: "Brave Browser", window, keys: "return" });
  have(front!, other);
  expect(await press("b1")).toMatchObject({ isError: false });
  expect((await press("b2")).text).toContain("and not to b2. Nothing was pressed");
  // The bars that a window in full screen has are no windows.
  const bar = { ...other, title: "Brave Browser", bounds: { width: 1400, height: 40 } };
  const behind = { ...front, is_focused: false };
  have(behind, bar);
  expect(await press()).toMatchObject({ isError: false });
  expect((await call("a", "computer_windows")).text).not.toContain("b2");
  have(behind, other);
  const steps = [{ do: "press", keys: "return" }];
  expect((await call("a", "computer_do", { app: "Brave Browser", steps })).text).toContain("could go to the wrong one");
});

test("an address is only opened in a browser, and none that is kept from agents", async () => {
  browse("news.example");
  closed = ["bank.example"];
  const go = async (app: string, address: string) => (await call("a", "computer_go", { app, address })).text;
  expect(await go("Brave Browser", "bank.example/pay")).toContain("The person keeps");
  expect(await go("Brave Browser", "localhost:4480")).toContain("only the person's to use");
  expect(await go("Brave Browser", "file:///etc/hosts")).toContain("not the address of a web page");
  writeFileSync(join(folder, "windows"), "[]");
  expect(await go("No such app", "news.example")).toContain("not known as a browser");
});

test("a window is told in lines, without what is only around other things", () => {
  const button = { role: "button", name: "7", ref_id: "@s1:e2", available_actions: ["Click"] };
  const list = { role: "list", ref_id: "@s1:e3", children_count: 40 };
  const field = { role: "textfield", ref_id: "@s1:e4", value: "a", states: ["focused"] };
  const tree = { role: "window", name: "Main", children: [{ role: "group", children: [button, list] }, field] };
  expect(treeOf({ app: "Calculator", tree, complete: true })).toBe(
    [
      "Calculator",
      'window "Main"',
      '  @s1:e2 button "7"',
      "  @s1:e3 list … 40 inside",
      '  @s1:e4 textfield = "a" [focused]',
    ].join("\n"),
  );
});

const screenOf = (window: object, children: object[]) => {
  writeFileSync(join(folder, "windows"), JSON.stringify([window]));
  writeFileSync(join(folder, "field"), JSON.stringify({ app: "Notes", window, tree: { role: "window", children } }));
};
const NOTES = { id: "w1", app_name: "Notes", title: "Notes", bounds: { x: 0, y: 0, width: 800, height: 600 } };

test("after a click an agent hears what is different, in a window that it has looked at", async () => {
  const save = (ref_id: string, states: string[]) => ({ role: "button", name: "Save", ref_id, states });
  screenOf(NOTES, [save("@s2:e1", ["collapsed"]), { role: "statictext", name: "Draft" }]);
  const before = await click("a", "@s2:e1");
  expect(before.text).not.toContain("different");
  const known = knownNothing();
  const run = async (name: string, args: Record<string, unknown>) => {
    const { content } = await runTool(computerTools(computer, user("a"), known), name, args);
    return content[0]?.type === "text" ? content[0].text : "";
  };
  await run("computer_look", { app: "Notes" });
  expect(await run("computer_click", { ref: "@s2:e1" })).toContain("Nothing in the window is different yet");
  screenOf(NOTES, [save("@s3:e1", ["focused"]), { role: "statictext", name: "Saved" }]);
  const { text } = { text: await run("computer_click", { ref: "@s2:e1" }) };
  expect(text.split("\n").slice(1)).toEqual([
    "Different in the window now:",
    '+ statictext "Saved"',
    '- statictext "Draft"',
  ]);
});

test("what an app does not bring into view is scrolled to, as long as that moves it", async () => {
  screenOf(NOTES, [{ role: "button", name: "Save", ref_id: "@s2:e1" }]);
  await call("a", "computer_look", { app: "Notes" });
  writeFileSync(join(folder, "low"), "1300");
  expect(await click("a", "@s2:e1")).toMatchObject({ isError: false });
  expect(readFileSync(join(folder, "scrolled"), "utf8")).toBe("down down ");
  writeFileSync(join(folder, "low"), "1300");
  writeFileSync(join(folder, "stuck"), "");
  expect(await click("a", "@s2:e1")).toMatchObject({ isError: true, text: expect.stringContaining("open that first") });
});

test("an agent does nothing in the window that the person is using, and does elsewhere", async () => {
  let rested = 0;
  computer = new Computer({
    ...{ program: join(folder, "agent-desktop"), isOn: () => true, held: () => undefined, kept, onChange: () => {} },
    ...{ patience: 0, rested: () => rested },
  });
  screenOf({ ...NOTES, is_focused: true }, [{ role: "button", name: "Save", ref_id: "@s2:e1" }]);
  await call("a", "computer_look", { app: "Notes" });
  expect(await click("a", "@s2:e1")).toMatchObject({
    isError: true,
    text: expect.stringContaining("The person is using"),
  });
  expect(existsSync(join(folder, "screen")) && readFileSync(join(folder, "screen"), "utf8")).not.toContain("click");
  rested = 5_000;
  expect(await click("a", "@s2:e1")).toMatchObject({ isError: false });
  rested = 0;
  writeFileSync(join(folder, "windows"), JSON.stringify([{ ...NOTES, is_focused: false }]));
  expect(await click("a", "@s2:e1")).toMatchObject({ isError: false });
});

/** What agent-desktop says to these calls: an error has a `code`. */
const says = (command: string, ...answers: object[]) =>
  writeFileSync(
    join(folder, `say-${command}`),
    JSON.stringify(answers.map((one) => ("code" in one ? { ok: false, error: one } : { ok: true, data: one }))),
  );
const callsOf = (command: string) =>
  existsSync(join(folder, "calls"))
    ? readFileSync(join(folder, "calls"), "utf8")
        .split("\n")
        .filter((line) => line.startsWith(`${command} `))
        .map((line) => JSON.parse(line.slice(command.length + 1)) as Record<string, unknown>)
    : [];
const UNPROVEN = { code: "ACTION_FAILED", message: "Post-action state does not match the requested change" };
const type = (args: object = {}) => call("a", "computer_type", { ref: "@s2:e1", text: "Ada", ...args });

test("what was typed counts as done once the field has it, and is never typed twice when nobody can say so", async () => {
  says("type", UNPROVEN);
  // Before, its states, and then as it says so a moment later.
  says("get", { value: "Dear " }, { value: [] }, { value: "Dear " }, { value: "Dear Ada" });
  expect(await type()).toMatchObject({ isError: false, text: expect.stringContaining("Done") });
  expect(callsOf("type")).toHaveLength(1);
  // An app that writes it in its own way.
  says("get", { value: "Dear " }, { value: [] }, { value: "Dear ADA" });
  expect(await type()).toMatchObject({ isError: true, text: expect.stringContaining('says "Dear ADA" now') });
  says("get", { value: "" }, { value: ["secure"] });
  expect(await type()).toMatchObject({ isError: true, text: expect.stringContaining("hides what is in it") });
  expect(callsOf("type")).toHaveLength(3);
});

test("what surely did not get into a field is written in another way, once", async () => {
  says("type", UNPROVEN);
  says("set_value", UNPROVEN);
  says("get", { value: "" }, { value: [] }, { value: "" }, { value: "" }, { value: "" }, { value: "Ada" });
  expect((await type()).text).toContain("took a second way");
  expect(callsOf("set_value")).toEqual([{ ref_id: "@s2:e1", value: "Ada" }]);
  says("get", { value: "What is it about?" }, { value: [] }, { value: "What is it about?" });
  const failed = await type();
  expect(failed).toMatchObject({ isError: true, text: expect.stringContaining("did not get into the field") });
  // These words may only be what the field shows while it is empty: key by key nothing of them is written.
  expect(callsOf("type").at(-1)).toEqual({ ref_id: "@s2:e1", text: "Ada", interval_ms: 20 });
  expect(callsOf("set_value")).toHaveLength(1);
});

test("steps go on after a text that the field got later than agent-desktop looked", async () => {
  const done = { ok: true, data: { disposition: { delivery: "delivered_verified" } } };
  says("batch", { results: [{ ok: false, error: UNPROVEN }] }, { results: [done, done] });
  says("get", { value: "" }, { value: [] }, { value: "Ada" });
  const steps = [
    { do: "type", ref: "@s2:e1", text: "Ada" },
    { do: "click", ref: "@s2:e2" },
  ];
  const { text, isError } = await call("a", "computer_do", { app: "Notes", steps });
  expect({ isError, lines: text.split("\n").slice(0, 2) }).toEqual({
    isError: false,
    lines: ["1. type: Done: the field has it", "2. click: Done"],
  });
  expect(callsOf("batch").map(({ commands_json }) => String(commands_json).match(/"command":"(type|click)"/g))).toEqual(
    [['"command":"type"', '"command":"click"'], ['"command":"click"']],
  );
});

const found = (ref_id: string, role: string, name: string) => ({ ref_id, role, name });

test("a thing is clicked by its name when only one is called so, and else nothing is", async () => {
  screenOf(NOTES, []);
  says("find", {
    matches: [
      found("@f1:e1", "statictext", "Save"),
      found("@f1:e2", "button", "save"),
      found("@f1:e3", "button", "Save as…"),
    ],
  });
  says("click", { disposition: { delivery: "delivered_verified" } });
  const press = (name: string) => call("a", "computer_click", { app: "Notes", name });
  expect(await press("Save")).toMatchObject({ isError: false, text: expect.stringContaining("Done") });
  expect(callsOf("click")).toMatchObject([{ ref_id: "@f1:e2" }]);
  says("find", { matches: [found("@f2:e1", "button", "Delete"), found("@f2:e2", "button", "Delete")] });
  const several = await press("Delete");
  expect(several).toMatchObject({ isError: true, text: expect.stringContaining('@f2:e2 button "Delete"') });
  says("find", { matches: [] });
  expect(await press("Send")).toMatchObject({ isError: true, text: expect.stringContaining("Nothing in the window") });
  expect(callsOf("click")).toHaveLength(1);
});

test("steps may name what only the step before brings up, and it is looked for when it is its turn", async () => {
  const done = { ok: true, data: { disposition: { delivery: "delivered_verified" } } };
  says("batch", { results: [done] });
  says("find", { matches: [found("@f1:e1", "button", "OK")] });
  const steps = [
    { do: "click", ref: "@s2:e1" },
    { do: "click", name: "OK" },
  ];
  expect(await call("a", "computer_do", { app: "Notes", steps })).toMatchObject({ isError: false });
  const batches = callsOf("batch").map(({ commands_json }) => String(commands_json));
  expect(batches).toHaveLength(2);
  expect(batches[1]).toContain("@f1:e1");
});

test("a window with too much in it is searched by its parts, the main one first, and so at once the next time", async () => {
  screenOf(NOTES, []);
  const part = (ref_id: string, role: string, children_count: number) => ({ ref_id, role, children_count });
  says("snapshot", { tree: { children: [part("@o:e1", "group", 90), part("@o:e2", "webarea", 40)] } });
  const late = { code: "TIMEOUT", message: "Operation exceeded its deadline" };
  says("find", late, { matches: [found("@f1:e1", "link", "Upload")] });
  const known = knownNothing();
  const search = async () => {
    const { content } = await runTool(computerTools(computer, user("a"), known), "computer_find", {
      app: "Notes",
      text: "Upload",
    });
    return content[0]?.type === "text" ? content[0].text : "";
  };
  expect(await search()).toStartWith('@f1:e1 link "Upload"\n(Only a part');
  await search();
  expect(callsOf("find").map(({ root }) => root)).toEqual([undefined, "@o:e2", "@o:e2"]);
});

test("after a click an agent hears which window came, with what is in it", async () => {
  screenOf(NOTES, []);
  says("click", { disposition: { delivery: "delivered_verified" } });
  const sheet = { ...NOTES, id: "w2", title: "Save as" };
  says("list_windows", ...[NOTES]);
  writeFileSync(
    join(folder, "say-list_windows"),
    JSON.stringify([[NOTES], [NOTES], [NOTES, sheet]].map((data) => ({ ok: true, data }))),
  );
  says("snapshot", { app: "Notes", window: sheet, tree: found("@n:e1", "textfield", "Name") });
  const { text } = await call("a", "computer_press", { app: "Notes", keys: "return" });
  expect(text).toContain('It opened the window w2 "Save as"\nIn w2:\nNotes\n@n:e1 textfield "Name"');
});

test("the real mouse acts only in a window that is in front, and the person gets back what they had there", async () => {
  const did: string[] = [];
  let isInFront = false;
  const show = () => writeFileSync(join(folder, "windows"), JSON.stringify([{ ...NOTES, is_focused: isInFront }]));
  let rested = Infinity;
  computer = new Computer({
    ...{ program: join(folder, "agent-desktop"), isOn: () => true, held: () => undefined, kept, onChange: () => {} },
    ...{ patience: 0, rested: () => rested },
    desk: {
      take: async () => ({
        isLeft: async () => true,
        giveBack: async () => void did.push("gave back"),
      }),
      bring: async (app) => {
        did.push(`brought ${app}`);
        show();
      },
    },
  });
  screenOf(NOTES, [{ role: "button", name: "Save", ref_id: "@s2:e1" }]);
  await call("a", "computer_look", { app: "Notes" });
  says("double_click", { disposition: { delivery: "delivered_verified" } });
  const act = (action: string) => call("a", "computer_mouse", { action, ref: "@s2:e1" });
  expect(await act("double_click")).toMatchObject({ isError: true, text: expect.stringContaining("nothing was done") });
  expect(callsOf("double_click")).toEqual([]);
  isInFront = true;
  expect(await act("double_click")).toMatchObject({ isError: false });
  expect(did).toEqual(["brought Notes", "gave back", "brought Notes", "gave back"]);
  // What it rests on would be gone at once.
  show();
  await act("hover");
  expect(did).toHaveLength(4);
  await call("a", "computer_press", { app: "Notes", keys: "escape" });
  expect(did.at(-1)).toBe("gave back");
  expect(did).toHaveLength(5);
  // The person touches something while the mouse rests.
  await act("hover");
  expect(did).toHaveLength(5);
  rested = 0;
  for (const until = Date.now() + 2000; did.length === 5 && Date.now() < until;) await Bun.sleep(10);
  expect(did).toHaveLength(6);
});
