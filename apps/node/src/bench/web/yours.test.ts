import { type NodeMessage, OWN_ENGINE, WEB, type WebConfig, type WebLink } from "@veynode/protocol";
import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import type { Fields } from "./cdp";
import { WebPages } from "./pages";

type Command = { id: number; method: string; params: Fields; sessionId?: string };
type Page = { targetId: string; type: string; url: string; openerId?: string };

let folder: string;
let pages: WebPages;
let web: WebConfig;
let links: (WebLink | undefined)[];
/** What the browser was asked for. */
let asked: string[];
/** Its tabs. The first one is only the person's. */
let targets: Page[];
/** The person says whether a program may connect. */
let allow: () => Promise<boolean>;
let browser: Bun.Server<undefined>;
/** The tabs that are to be in a browser of their own choice. */
let engines: Record<string, string>;
/** Whether the tab is there in Veynode. */
let hasTab: boolean;
/** Where the app is that is in front. */
let front: string;
/** For how long the person has done nothing, each time that is asked. */
let rests: number[];
/** The page has the focus by itself, or is only told so. */
let focus: { is: boolean; told: boolean };
let sockets: Set<Bun.ServerWebSocket<undefined>>;
/** The last one of a page. */
let session: string;

const say = (said: object) => {
  for (const socket of sockets) socket.send(JSON.stringify(said));
};
const answers: Record<string, (params: Fields, sessionId?: string) => object | void> = {
  "Target.createTarget": ({ url }) => {
    const targetId = `page${targets.length}`;
    targets.push({ targetId, type: "page", url: String(url) });
    return { targetId };
  },
  "Target.attachToTarget": ({ targetId }) => ({ sessionId: (session = `of ${String(targetId)} ${asked.length}`) }),
  "Emulation.setFocusEmulationEnabled": ({ enabled }) => void (focus.told = enabled === true),
  "Runtime.evaluate": ({ expression }) =>
    expression === "document.hasFocus()" ? { result: { value: focus.told || focus.is } } : {},
  "Page.getFrameTree": () => ({ frameTree: { frame: { id: "f", url: "https://shop.example/", loaderId: "l" } } }),
  "Page.createIsolatedWorld": () => ({ executionContextId: 1 }),
  "Target.getTargets": () => ({ targetInfos: targets }),
  "Target.closeTarget": ({ targetId }) => void (targets = targets.filter((one) => one.targetId !== targetId)),
  /** What a page does that somebody pressed something in. */
  "Test.open": ({ name, features }, sessionId) => {
    const openerId = sessionId!.split(" ")[1]!;
    targets.push({ targetId: `${String(name)} of ${openerId}`, type: "page", url: "https://id.example/", openerId });
    say({ method: "Page.windowOpen", params: { url: "https://id.example/", windowFeatures: features }, sessionId });
  },
  /** The person closes its tab. */
  "Test.closed": (_, sessionId) => {
    say({ method: "Target.detachedFromTarget", params: { sessionId, targetId: sessionId!.split(" ")[1] } });
  },
};

beforeEach(async () => {
  folder = mkdtempSync(join(tmpdir(), "veynode-yours-"));
  [asked, links, sockets] = [[], [], new Set()];
  targets = [{ targetId: "bank", type: "page", url: "https://bank.example/" }];
  allow = () => Promise.resolve(true);
  hasTab = true;
  engines = {};
  [front, focus, rests] = ["/Applications/Brave.app", { is: false, told: false }, []];
  web = { engine: "yours/brave", closedToAgents: [] };
  browser = Bun.serve({
    port: 0,
    hostname: "127.0.0.1",
    fetch: async (request, server) => {
      if (!request.headers.has("upgrade")) return new Response("", { status: 404 });
      if (!(await allow())) return new Response("", { status: 403 });
      return server.upgrade(request) ? undefined : new Response("", { status: 400 });
    },
    websocket: {
      open: (socket) => void sockets.add(socket),
      close: (socket) => void sockets.delete(socket),
      message: (socket, text) => {
        const { id, method, params, sessionId } = JSON.parse(String(text)) as Command;
        asked.push(method);
        socket.send(JSON.stringify({ id, result: answers[method]?.(params, sessionId) ?? {} }));
      },
    },
  });
  await Bun.write(join(folder, "DevToolsActivePort"), `${browser.port}\n/devtools/browser/1`);
  const found = () => [
    { id: "brave", name: "Brave", program: "/Applications/Brave.app/Contents/MacOS/Brave", folder },
    { id: "arc", name: "Arc", program: "", folder: join(folder, "arc") },
  ];
  pages = new WebPages({
    home: folder,
    own: join(folder, "own"),
    program: "",
    page: "",
    found,
    rested: () => rests.shift() ?? 5_000,
    front: () => Promise.resolve(front),
  });
  pages.begin(
    () => web,
    () => void links.push(pages.engines.link),
    () => hasTab,
    () => false,
    (tabId) => engines[tabId],
  );
});
afterEach(async () => {
  await pages.stop();
  await browser.stop(true);
  rmSync(folder, { recursive: true });
});

/** Watches a tab. `said`: what comes first of that event. */
function watch(tabId = "tab") {
  const heard: NodeMessage[] = [];
  const waiting = new Map<string, (params: object) => void>();
  const ended = Promise.withResolvers<string | undefined>();
  const answered = new Map<number, (said: { error?: { message: string } }) => void>();
  const send = (_kind: number, payload: Uint8Array) => {
    const one = JSON.parse(new TextDecoder().decode(payload)) as { id?: number; method: string; params: object };
    if (one.id === undefined) waiting.get(one.method)?.(one.params);
    else answered.get(one.id)?.(one as never);
  };
  const { watching, opened } = pages.open(tabId, false, { send, closed: (_taken, why) => ended.resolve(why) });
  let id = 0;
  const command = (method: string, params = {}) =>
    new Promise<{ error?: { message: string } }>((resolve) => {
      answered.set(++id, resolve);
      const text = new TextEncoder().encode(JSON.stringify({ id, method, params }));
      watching.type(Uint8Array.of(WEB.text, ...text));
    });
  const said = (method: string) => new Promise<object>((resolve) => waiting.set(method, resolve));
  return { heard, watching, opened, command, said, ended: ended.promise };
}

test("the person is asked in their browser, and a page is one more tab there", async () => {
  const answer = Promise.withResolvers<boolean>();
  allow = () => answer.promise;
  const { opened } = watch();
  while (pages.engines.link !== "asks") await new Promise(setImmediate);
  answer.resolve(true);
  expect(await opened).toEqual({ engine: "Brave", isYours: true });
  expect(links).toEqual(["asks", "on"]);
  expect(targets).toHaveLength(2);
});

test("it says why there is no connection", async () => {
  allow = () => Promise.resolve(false);
  await expect(watch().opened).rejects.toThrow("Brave did not let Veynode in");
  expect(pages.engines.link).toBe("refused");
  await browser.stop(true);
  await expect(watch().opened).rejects.toThrow("Brave cannot be reached");
  expect(pages.engines.link).toBe("off");
  // That is not said of the next one.
  web = { ...web, engine: "yours/arc" };
  await pages.configChanged();
  expect(pages.engines.link).toBeUndefined();
});

test("nothing is done to the browser itself, nor to the tabs that are the person's", async () => {
  const { opened, command, said } = watch();
  await opened;
  for (const method of ["Network.getAllCookies", "Network.clearBrowserCookies", "Storage.getCookies", "Browser.close"])
    expect((await command(method)).error).toBeDefined();
  // What the person presses in that browser itself opens there.
  await command("Test.open", { name: "theirs", features: ["toolbar"] });
  await command("Input.dispatchMouseEvent", { type: "mousePressed" });
  // A tab that a page opens gets one in Veynode, and a small window is shown over it.
  await command("Test.open", { name: "tab", features: ["toolbar"] });
  while (targets.some(({ targetId }) => targetId === "tab of page1")) await new Promise(setImmediate);
  const popup = said("Veynode.popup");
  await command("Test.open", { name: "window", features: ["width=400", "height=300"] });
  expect(await popup).toEqual({ id: "tab/window of page1", width: 400, height: 300 });
  await pages.clear();
  expect(targets.map(({ targetId }) => targetId)).toEqual(["bank", "page1", "theirs of page1", "window of page1"]);
  // Another browser is chosen.
  web = { ...web, engine: OWN_ENGINE };
  await pages.configChanged();
  while (sockets.size > 0) await new Promise(setImmediate);
  expect(targets).toHaveLength(4);
  // And that one again, which finds its tab.
  web = { ...web, engine: "yours/brave" };
  await watch().opened;
  expect(targets).toHaveLength(4);
  expect(asked.filter((method) => /^(Browser|Storage)\.|Cookies/.test(method))).toEqual([]);
});

test("a tab closed for good here is closed there too, also when nobody has looked at it for long", async () => {
  const { opened } = watch();
  await opened;
  pages.gone("tab");
  expect(targets).toHaveLength(2);
  // It rests there, as it does after a while without anybody.
  await pages.link(false);
  await pages.link(true);
  hasTab = false;
  pages.gone("tab");
  while (targets.length > 1) await new Promise(setImmediate);
  expect(targets.map(({ targetId }) => targetId)).toEqual(["bank"]);
});

test("what a page asks while nobody watches it here is the person's to answer in their browser", async () => {
  const { opened, watching } = watch();
  await opened;
  watching.leave();
  // It has a session of its own from then on.
  while (!asked.includes("Target.detachFromTarget")) await new Promise(setImmediate);
  asked = [];
  const params = { type: "beforeunload", message: "", url: "https://id.example/" };
  say({ method: "Page.javascriptDialogOpening", params, sessionId: session });
  while (!(await pages.asks("tab"))) await new Promise(setImmediate);
  expect(asked).not.toContain("Page.handleJavaScriptDialog");
});

test("a tab that the person closes in their browser is gone here too", async () => {
  const { opened, command, ended } = watch();
  await opened;
  void command("Test.closed");
  expect(await ended).toBe("The page was closed");
});

test("a page that is watched there hears that nobody does any more, before the connection ends", async () => {
  const { opened } = watch();
  await opened;
  const before = asked.length;
  await pages.link(false);
  expect(asked.slice(before)).toEqual(["Page.addScriptToEvaluateOnNewDocument"]);
});

test("one tab is in their browser while all others are not, and ends with that tab's choice", async () => {
  web = { ...web, engine: OWN_ENGINE };
  engines = { bank: "yours/brave" };
  expect([pages.isYours("bank"), pages.isYours("tab")]).toEqual([true, false]);
  expect(await pages.linkFor("bank", 1000)).toBe("on");
  expect(await watch("bank").opened).toEqual({ engine: "Brave", isYours: true });
  // Something else in the settings of the browser does not end it.
  await pages.configChanged();
  expect([pages.engines.link, sockets.size]).toEqual(["on", 1]);
});

test("an agent that waits for the connection hears a no, and does not have the person asked again", async () => {
  web = { ...web, engine: OWN_ENGINE };
  engines = { bank: "yours/brave" };
  let times = 0;
  const answer = Promise.withResolvers<boolean>();
  allow = () => (times++, answer.promise);
  expect(await pages.linkFor("bank", 1)).toBe("asks");
  answer.resolve(false);
  while (pages.engines.link !== "refused") await new Promise(setImmediate);
  expect(await pages.linkFor("bank", 1000, true)).toBe("refused");
  expect(times).toBe(1);
});

test("an agent waits only while the person is in that very tab, which is told that it has the focus always", async () => {
  /** How often it had to look whether they have left it. */
  const waited = async () => {
    rests = [2_990, 2_990, 2_990];
    await pages.act("tab", "https://shop.example/", { name: "Agent", color: "#000000" }, (_look, hand) => hand.quiet());
    return rests.length < 2;
  };
  expect(await waited()).toBe(false);
  focus.is = true;
  expect(await waited()).toBe(true);
  expect(focus.told).toBe(true);
  front = "/Applications/Notes.app";
  expect(await waited()).toBe(false);
});
