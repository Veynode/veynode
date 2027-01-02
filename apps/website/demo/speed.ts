/**
 * Measures how the web app opens chats, goes back, shows what an agent writes and sends, on a phone made slower:
 * `bun run speed [commit]`, without one what is in the folder now. It fails when something is drawn more often than it
 * may be (`MOST`); the times are only told, since they depend on the computer and on what else it does.
 *
 * It builds the app as build.ts does, opens it with made-up chats (speed-page.ts) in a browser without a window, and
 * presses on it as a finger does. All of it is in one temporary folder, which goes at the end, also after Ctrl+C.
 */
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { buildApp } from "./app";

const HERE = import.meta.dir;
const ROUNDS = 3;
const SCREEN = { width: 390, height: 844 };
/** About what a phone in the middle of the market is beside this computer. */
const SLOWER = 4;
const HOLD_MS = 90;
/** How long each scene is watched after the finger is up: the slide, and what is put off until after it. */
const WATCH_MS = 1600;
const WORDS = { times: 24, every: 64 };

const BROWSERS = [
  ...["Google Chrome", "Brave Browser", "Chromium", "Microsoft Edge"].map(
    (name) => `/Applications/${name}.app/Contents/MacOS/${name}`,
  ),
  ...["google-chrome", "chromium", "chromium-browser", "brave-browser", "microsoft-edge"].map((name) =>
    Bun.which(name),
  ),
];

type Scene = "open" | "back" | "again" | "another" | "writing" | "sending";
type Count = { commits: number; components: number };
type Result = Count & { longest: number; wait: number; byName: Record<string, number> };

/**
 * Some more than the most there was in many rounds: whether the page is built while the finger is down or only after it
 * makes a difference, and Chromium's timers are late just then. Less is always fine; lower these once it is for good.
 */
const MOST: Record<Scene, Count> = {
  open: { commits: 40, components: 1650 },
  back: { commits: 9, components: 60 },
  again: { commits: 29, components: 1350 },
  another: { commits: 33, components: 1500 },
  writing: { commits: 80, components: 1300 },
  sending: { commits: 60, components: 1300 },
};

const folder = mkdtempSync(join(tmpdir(), "veynode-speed-"));
let browser: Bun.Subprocess | undefined;
let server: Bun.Server<undefined> | undefined;

async function cleanUp() {
  browser?.kill("SIGKILL");
  await browser?.exited;
  await server?.stop(true);
  // What the browser started may write for a moment yet.
  rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
}
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"] as const)
  process.on(signal, () => void cleanUp().finally(() => process.exit(1)));

/** The page around the app at `/`, the app at `/demo/`. */
async function serve() {
  const app = join(folder, "app");
  await buildApp({ out: app, inside: folder, commit: process.argv[2], isMeasured: true });
  const made = await Bun.build({ entrypoints: [join(HERE, "speed-page.ts")], target: "browser" });
  const script = await made.outputs[0]!.text();
  const hook = await Bun.file(join(HERE, "speed-hook.js")).text();
  const start = (await Bun.file(join(app, "start.html")).text()).replace(
    "<head>",
    () => `<head><script>${hook}</script>`,
  );
  const html = { "content-type": "text/html" };
  const page = `<!doctype html><html data-theme="light"><meta name="viewport" content="width=device-width"><body style="margin:0"><iframe style="border:0;display:block;width:100vw;height:100vh"></iframe><script type="module" src="/page.js"></script></body></html>`;
  return Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    async fetch(request) {
      const path = decodeURIComponent(new URL(request.url).pathname);
      if (path === "/") return new Response(page, { headers: html });
      if (path === "/page.js") return new Response(script, { headers: { "content-type": "text/javascript" } });
      if (path === "/demo/start") return new Response(start, { headers: html });
      const from = path.startsWith("/demo/pages/") ? resolve(HERE, "../public") : folder;
      const file = Bun.file(join(from, path.replace(/^\/demo\//, from === folder ? "app/" : "demo/")));
      return (await file.exists()) ? new Response(file) : new Response(null, { status: 404 });
    },
  });
}

type Event = { name: string; cat: string; ph: string; ts: number; dur?: number; pid: number; tid: number };

/** The browser's page, by the DevTools protocol. */
async function openBrowser() {
  const program = process.env.VEYNODE_SPEED_BROWSER ?? BROWSERS.find((path) => path && existsSync(path));
  if (!program) throw new Error("No Chrome, Brave, Chromium or Edge here. VEYNODE_SPEED_BROWSER says where one is.");
  const profile = join(folder, "profile");
  browser = Bun.spawn(
    [
      program,
      "--headless=new",
      "--remote-debugging-port=0",
      `--user-data-dir=${profile}`,
      "--no-first-run",
      "--disable-extensions",
      "--disable-background-networking",
      "about:blank",
    ],
    { stdout: "ignore", stderr: "ignore" },
  );
  const told = join(profile, "DevToolsActivePort");
  for (let tries = 0; !existsSync(told); tries++) {
    if (tries > 200 || browser.exitCode !== null) throw new Error(`${program} did not start`);
    await Bun.sleep(100);
  }
  const port = (await Bun.file(told).text()).split("\n")[0];
  const pages = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()) as any[];
  const socket = new WebSocket(pages.find((one) => one.type === "page").webSocketDebuggerUrl);
  await new Promise((done) => (socket.onopen = done));

  const waiting = new Map<number, (answer: any) => void>();
  let sent = 0;
  let events: Event[] = [];
  let traced = () => {};
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data as string);
    if (message.method === "Tracing.dataCollected") events.push(...message.params.value);
    else if (message.method === "Tracing.tracingComplete") traced();
    else waiting.get(message.id)?.(message);
  };
  const send = async (method: string, params: object = {}) => {
    const id = ++sent;
    const answer = await new Promise<any>((done) => {
      waiting.set(id, done);
      socket.send(JSON.stringify({ id, method, params }));
    });
    waiting.delete(id);
    if (answer.error) throw new Error(`${method}: ${answer.error.message}`);
    return answer.result;
  };
  /** Runs there, with the window of the app and its document at hand. */
  const run = async (code: string) => {
    const expression = `(async()=>{const app=document.querySelector("iframe").contentWindow,page=app.document;${code}})()`;
    const { result, exceptionDetails } = await send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
  };
  return {
    send,
    run,
    async trace(body: () => Promise<void>): Promise<Event[]> {
      events = [];
      const whole = new Promise<void>((done) => (traced = done));
      const includedCategories = ["disabled-by-default-devtools.timeline", "blink.user_timing"];
      await send("Tracing.start", { transferMode: "ReportEvents", traceConfig: { includedCategories } });
      await body();
      await send("Tracing.end");
      await whole;
      return events;
    },
  };
}

type Page = Awaited<ReturnType<typeof openBrowser>>;

async function until(page: Page, isSo: string) {
  // Asked anew each time: the app's document is another one once it has loaded.
  for (let tries = 0; !(await page.run(`return !!(${isSo})`)); tries++) {
    if (tries > 200) throw new Error(`Waited in vain for ${isSo}`);
    await Bun.sleep(50);
  }
}

const row = (id: string) => `[...page.querySelectorAll('a[href*="/s/${id}"]')].find((a)=>a.checkVisibility())`;
const chat = (id: string) => `page.querySelector('[data-chat="${id}"]')`;
const BACK = `[...page.querySelectorAll('button[aria-label="Back"]')].findLast((b)=>b.checkVisibility())`;
const inComposer = (id: string, part: string) => `${chat(id)}.querySelector('[data-slot="composer-${part}"]')`;
/** Some of it is on the screen, with its rows. Where the browser moves it, this says where it is just then. */
const isSeen = (id: string) =>
  `((c)=>!!c&&!!c.querySelector("[data-row]")&&c.checkVisibility({visibilityProperty:true,opacityProperty:true})&&c.getBoundingClientRect().left<app.innerWidth-1)(${chat(id)})`;
const isGoing = (id: string) =>
  `((c)=>!c||!c.checkVisibility({visibilityProperty:true})||c.getBoundingClientRect().left>1)(${chat(id)})`;

/** A finger on it for a moment, and how long after that what it asked for begins to show. */
async function press(page: Page, what: string, isThere: string): Promise<() => Promise<number>> {
  const at = await page.run(
    `const r=(${what}).getBoundingClientRect();return {x:Math.round(r.left+Math.min(r.width/2,120)),y:Math.round(r.top+r.height/2)}`,
  );
  await page.run(
    `app.__wait=null;app.addEventListener("pointerup",(e)=>{const look=()=>${isThere}?app.__wait=app.performance.now()-e.timeStamp:app.requestAnimationFrame(look);app.requestAnimationFrame(look)},{once:true,capture:true})`,
  );
  await page.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [at] });
  await Bun.sleep(HOLD_MS);
  await page.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  return () => page.run("return app.__wait");
}

async function round(page: Page, address: string): Promise<Record<Scene, Result>> {
  const { send, run, trace } = page;
  await send("Emulation.setCPUThrottlingRate", { rate: 1 });
  await send("Page.navigate", { url: address });
  await until(page, row("long-a"));
  // What the app does once it has started.
  await Bun.sleep(2500);
  // What waits for an answer lies over the foot of the list.
  await run(`(${row("long-a")}).scrollIntoView({block:"center"})`);
  await Bun.sleep(500);
  await send("Emulation.setCPUThrottlingRate", { rate: SLOWER });
  const results = {} as Record<Scene, Result>;
  const scene = async (name: Scene, act: () => Promise<() => Promise<number>>) => {
    let wait = 0;
    await run("Object.assign(app.__draws,{commits:0,byName:{}})");
    const events = await trace(async () => {
      await run('performance.mark("speed")');
      const waited = await act();
      await Bun.sleep(WATCH_MS);
      wait = await waited();
    });
    if (wait === null) throw new Error(`${name}: what was pressed did not come`);
    const mark = events.find((e) => e.name === "speed" && e.cat.includes("user_timing"))!;
    const tasks = events.filter((e) => e.pid === mark.pid && e.tid === mark.tid && e.name.endsWith("RunTask"));
    const { commits, byName } = (await run("return app.__draws")) as Pick<Result, "commits" | "byName">;
    const components = Object.values(byName).reduce((sum, n) => sum + n, 0);
    const longest = Math.max(...tasks.filter((e) => e.ts > mark.ts).map((e) => (e.dur ?? 0) / 1000));
    results[name] = { commits, components, byName, longest, wait };
  };
  await scene("open", () => press(page, row("long-a"), isSeen("long-a")));
  await scene("back", () => press(page, BACK, isGoing("long-a")));
  await scene("again", () => press(page, row("long-a"), isSeen("long-a")));
  await press(page, BACK, isGoing("long-a"));
  await Bun.sleep(WATCH_MS);
  await scene("another", () => press(page, row("long-b"), isSeen("long-b")));
  await scene("writing", async () => {
    await run(`void write("long-b",${WORDS.times},${WORDS.every})`);
    await Bun.sleep((WORDS.times * WORDS.every) / 2);
    // On the words themselves, which do nothing: only how soon a frame comes after it.
    return press(page, chat("long-b"), "true");
  });
  // In the other one, whose agent is idle: the message rises, and the answer begins.
  await press(page, BACK, isGoing("long-b"));
  await Bun.sleep(WATCH_MS);
  await press(page, row("long-a"), isSeen("long-a"));
  await Bun.sleep(WATCH_MS);
  await press(page, inComposer("long-a", "editor"), "true");
  await Bun.sleep(600);
  await send("Input.insertText", { text: "Please look at the times again" });
  await Bun.sleep(600);
  await scene("sending", () => press(page, inComposer("long-a", "send"), "true"));
  return results;
}

const middle = (numbers: number[]) => numbers.toSorted((a, b) => a - b)[Math.floor(numbers.length / 2)]!;
const times = (numbers: number[]) =>
  `${Math.round(middle(numbers))} (${Math.round(Math.min(...numbers))}-${Math.round(Math.max(...numbers))})`;

/** Says what was measured, and whether all of it was within `MOST`. */
function report(rounds: Record<Scene, Result>[]): boolean {
  const line = (...cells: string[]) =>
    console.log(cells.map((cell, nth) => cell.padEnd([10, 16, 20, 20][nth] ?? 0)).join(""));
  line("", "draws (most)", "components (most)", "longest task, ms", "wait, ms");
  const over: string[] = [];
  for (const [name, most] of Object.entries(MOST) as [Scene, Count][]) {
    const all = rounds.map((one) => one[name]);
    const worst = all.reduce((a, b) => (b.components > a.components ? b : a));
    const commits = Math.max(...all.map((one) => one.commits));
    line(
      name,
      `${commits} (${most.commits})`,
      `${worst.components} (${most.components})`,
      times(all.map((one) => one.longest)),
      times(all.map((one) => one.wait)),
    );
    if (commits <= most.commits && worst.components <= most.components) continue;
    const names = Object.entries(worst.byName).toSorted(([, a], [, b]) => b - a);
    const first = names.slice(0, 12).map(([one, count]) => `${one} ${count}`);
    over.push(`${name}: drawn more often than it may be. Most of all: ${first.join(", ")}`);
  }
  for (const one of over) console.error(`\n${one}`);
  return over.length === 0;
}

const started = performance.now();
const seconds = () => Math.round((performance.now() - started) / 1000);
let isFine = false;
try {
  server = await serve();
  console.log(`Built in ${seconds()} s. ${ROUNDS} rounds, ${SLOWER} times slower than this computer:\n`);
  const page = await openBrowser();
  await page.send("Emulation.setDeviceMetricsOverride", { ...SCREEN, deviceScaleFactor: 2, mobile: false });
  await page.send("Emulation.setTouchEmulationEnabled", { enabled: true });
  const rounds: Record<Scene, Result>[] = [];
  for (let nth = 0; nth < ROUNDS; nth++) rounds.push(await round(page, server.url.href));
  isFine = report(rounds);
  console.log(`\n${seconds()} s`);
} finally {
  await cleanUp();
}
process.exit(isFine ? 0 : 1);
