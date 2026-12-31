import { demo } from "../node/node";
import { startAround, type Point } from "./around";
import { $, $$, moves, narrow } from "./dom";
import { isReady, type Live, renew, want } from "./frames";

type Side = "desktop" | "files" | "screen";
type Carry = [from: Side, name: string, to: Side];
/** There and back between each two, in the order of the buttons. */
const FLOWS: Carry[][] = [
  [
    ["desktop", "Harbour.jpg", "files"],
    ["files", "server notes.md", "desktop"],
  ],
  [
    ["files", "stations.csv", "screen"],
    ["screen", "Logo.png", "files"],
  ],
  [
    ["screen", "Recipes.md", "desktop"],
    ["desktop", "Invoice 0419.pdf", "screen"],
  ],
];
const COMPUTER = { desktop: "mac", files: "linux", screen: "mini" };
const DOCUMENTS = "/Users/mara/Documents";
const folderOf = (side: Side) => (side === "desktop" ? "/Users/mara/Desktop" : DOCUMENTS);

/** So long somebody has looked at it before it begins. */
const STAYS_MS = 500;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Until it is so, for some seconds at most. */
async function until(is: () => boolean, ms: number) {
  for (const end = performance.now() + ms; !is() && performance.now() < end;) await sleep(100);
  return is();
}

/**
 * Shows by itself how files are dragged between the desktop, Files and the screen, once somebody looks at it, and again by
 * the buttons under it. It presses and moves as a mouse would, and all of it is really done.
 */
export function startShow(stage: HTMLElement, live: Live) {
  const { drag, appWindow, toApp, fromApp } = startAround(stage, live);
  const pointer = document.querySelector<SVGElement>(".demo .around-pointer")!;
  const buttons = $$<HTMLButtonElement>(".demo .flows button");
  let at: Point = { x: 0, y: 0 };
  /** The one that goes on. Another one, or the visitor's own hand, ends it. */
  let run: AbortController | undefined;
  /** What it holds in the app: it hears of all until it is let go. */
  let on: Element | undefined;

  const place = () => {
    const { left, top } = stage.getBoundingClientRect();
    pointer.style.translate = `${at.x - left}px ${at.y - top}px`;
  };
  const say = (type: "pointerdown" | "pointermove" | "pointerup" | "pointercancel") => {
    const app = appWindow();
    if (!app || !on) return;
    const { x: clientX, y: clientY } = toApp(at);
    const [button, buttons] = [
      type === "pointermove" ? -1 : 0,
      type === "pointerdown" || type === "pointermove" ? 1 : 0,
    ];
    const how = { bubbles: true, cancelable: true, pointerId: 78, pointerType: "mouse", isPrimary: true };
    const target = on.isConnected ? on : app.document.body;
    target.dispatchEvent(new app.PointerEvent(type, { ...how, clientX, clientY, button, buttons }));
  };
  const press = () => {
    if (drag.press(at)) return;
    const { x, y } = toApp(at);
    on = appWindow()?.document.elementFromPoint(x, y) ?? undefined;
    say("pointerdown");
  };
  const move = () => {
    place();
    if (on) say("pointermove");
    else drag.move(at);
  };
  const letGo = (isDone: boolean) => {
    if (on) say(isDone ? "pointerup" : "pointercancel");
    else drag.end(isDone);
    on = undefined;
  };
  /** The place is asked for again and again, as the page may be scrolled meanwhile. */
  const glide = (to: () => Point | undefined, ms: number, stop: AbortSignal) =>
    new Promise<void>((done) => {
      const began = performance.now();
      const { left, top } = stage.getBoundingClientRect();
      const from = { x: at.x - left, y: at.y - top };
      const step = () => {
        const [end, box] = [to(), stage.getBoundingClientRect()];
        if (stop.aborted || !end) return done();
        const part = Math.min(1, (performance.now() - began) / ms);
        const k = part < 0.5 ? 4 * part ** 3 : 1 - (2 - 2 * part) ** 3 / 2;
        const start = { x: from.x + box.left, y: from.y + box.top };
        at = { x: start.x + (end.x - start.x) * k, y: start.y + (end.y - start.y) * k };
        move();
        if (part < 1) requestAnimationFrame(step);
        else done();
      };
      step();
    });

  /** The middle of a file, or without one a free place. */
  const spot = (side: Side, name?: string): Point | undefined => {
    if (side === "desktop") {
      const el = name === undefined ? $(".around-icons", stage) : $(`[data-file="${name}"] canvas`, stage);
      if (!el) return undefined;
      const { left, top, width, height } = el.getBoundingClientRect();
      return { x: left + width / 2, y: top + height * (name === undefined ? 0.8 : 0.5) };
    }
    const app = appWindow()?.document;
    if (side === "files") {
      const rows = [...(app?.querySelectorAll(`[data-in="${DOCUMENTS}"][data-name]`) ?? [])];
      const row = rows.find((el) => name === undefined || (el as HTMLElement).dataset.name === name);
      if (!row) return undefined;
      const { left, top, width, height } = row.getBoundingClientRect();
      if (name !== undefined) return fromApp({ x: left + Math.min(90, width / 2), y: top + height / 2 });
      return fromApp({ x: left + width / 2, y: live.h - 110 });
    }
    const [canvas, part] = [app?.querySelector("[data-slot=desktop] canvas, canvas"), demo.fileSpot("mini", name)];
    if (!canvas || !part) return undefined;
    const box = canvas.getBoundingClientRect();
    const k = Math.min(box.width / 1920, box.height / 1200);
    const [width, height] = [1920 * k, 1200 * k];
    return fromApp({
      x: box.left + (box.width - width) / 2 + part.x * width,
      y: box.top + (box.height - height) / 2 + part.y * height,
    });
  };

  const carry = async ([from, name, to]: Carry, stop: AbortSignal) => {
    const disk = demo.disk(COMPUTER[to]);
    // What came the last time would only be asked about.
    if (disk.in(folderOf(to)).some((one) => one.name === name)) disk.trash("show", [`${folderOf(to)}/${name}`]);
    await glide(() => spot(from, name), 650, stop);
    if (stop.aborted || !spot(from, name)) return;
    pointer.classList.add("down");
    press();
    await sleep(180);
    await glide(() => spot(to), 1250, stop);
    await sleep(stop.aborted ? 0 : 350);
    letGo(!stop.aborted);
    pointer.classList.remove("down");
    if (!stop.aborted) await until(() => stop.aborted || disk.in(folderOf(to)).some((one) => one.name === name), 5000);
    if (!stop.aborted) await sleep(700);
  };
  const canShow = () =>
    isReady(live) && FLOWS.flat().every(([from, name]) => spot(from, name)) && !!spot("files") && !!spot("screen");
  const play = async (which: number[]) => {
    run?.abort();
    const own = (run = new AbortController());
    const stop = own.signal;
    // Somebody may have gone elsewhere in it.
    if (isReady(live) && !canShow()) renew(live);
    else want(live);
    if (!(await until(() => stop.aborted || canShow(), 20_000)) || stop.aborted) return;
    const { left, top, width, height } = stage.getBoundingClientRect();
    at = { x: left + width * 0.93, y: top + height * 0.9 };
    place();
    stage.classList.add("playing");
    for (const n of which) {
      for (const button of buttons) button.setAttribute("aria-pressed", String(button === buttons[n]));
      for (const one of FLOWS[n]!) if (!stop.aborted) await carry(one, stop);
    }
    // Another one has begun, which has all of this now.
    if (run !== own) return;
    run = undefined;
    stage.classList.remove("playing");
    for (const button of buttons) button.setAttribute("aria-pressed", "false");
  };
  buttons.forEach((button, n) => button.addEventListener("click", () => void play([n])));
  stage.addEventListener("pointerdown", (e) => e.isTrusted && run?.abort(), { capture: true });

  // A file that is dropped beside the app would be opened in place of the page.
  for (const type of ["dragover", "drop"] as const)
    addEventListener(type, (event: DragEvent) => {
      if (event.dataTransfer?.types.includes("Files")) event.preventDefault();
    });

  if (!moves) return;
  let looks = 0;
  const eye = new IntersectionObserver(
    (seen) => {
      clearTimeout(looks);
      if (!seen.at(-1)!.isIntersecting || narrow.matches) return;
      // Not for somebody who only scrolls past: the app takes a while to start.
      looks = window.setTimeout(() => {
        eye.disconnect();
        if (!live.isUsed && !run) void play([0, 1, 2]);
      }, STAYS_MS);
    },
    { threshold: 0.6 },
  );
  eye.observe(stage);
}
