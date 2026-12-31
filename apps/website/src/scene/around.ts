import { demo } from "../node/node";
import { pictureOfFile } from "../node/finder";
import { $, isChinese } from "./dom";
import type { Live } from "./frames";

/** Where something is in the window of the browser. */
export type Point = { x: number; y: number };
type File_ = { name: string; isFolder: boolean };

const DESKTOP = "/Users/mara/Desktop";
const SLOP = 4;
/** A browser says again and again that files are over a page, also while they rest. */
const AGAIN_MS = 100;

/**
 * The desktop around the app. What is dragged out of the app is let go on it, as the app of a real computer has it
 * (`disk/drag_out`), and its own files are dragged into the app as a browser does that.
 */
export function startAround(stage: HTMLElement, live: Live) {
  const [icons, held, pane] = [$(".around-icons", stage), $(".around-held", stage), $(".around-window", stage)];
  const disk = demo.disk("mac");

  const isIn = (el: Element, { x, y }: Point) => {
    const { left, top, right, bottom } = el.getBoundingClientRect();
    return x >= left && y >= top && x < right && y < bottom;
  };
  const isOnDesktop = (at: Point) => isIn(stage, at) && !isIn(pane, at);
  const appWindow = () => live.frame?.contentWindow as (Window & typeof globalThis) | null | undefined;
  /** From the window of the browser to that of the app, which is drawn smaller, and back. */
  const toApp = ({ x, y }: Point): Point => {
    const { left, top, width } = live.el.getBoundingClientRect();
    const k = live.w / width;
    return { x: (x - left) * k, y: (y - top) * k };
  };
  const fromApp = ({ x, y }: Point): Point => {
    const { left, top, width } = live.el.getBoundingClientRect();
    const k = width / live.w;
    return { x: left + x * k, y: top + y * k };
  };

  const draw = () =>
    icons.replaceChildren(
      ...disk.in(DESKTOP).map(({ name, folder }) => {
        const icon = document.createElement("div");
        icon.dataset.file = name;
        icon.title = name;
        if (disk.arrived.includes(`${DESKTOP}/${name}`)) icon.className = "around-new";
        icon.append(
          pictureOfFile(name, folder === true),
          Object.assign(document.createElement("span"), { textContent: name }),
        );
        return icon;
      }),
    );
  disk.watch(draw);
  demo.fillDesktop();
  draw();
  const clock = $(".around-menubar span", stage);
  const tick = () =>
    (clock.textContent = new Date().toLocaleTimeString(isChinese ? "zh-CN" : "en", {
      hour: "numeric",
      minute: "2-digit",
    }));
  tick();
  setInterval(tick, 30_000);

  const show = (files: File_[]) => {
    const [first] = files;
    held.replaceChildren(
      pictureOfFile(first!.name, first!.isFolder),
      Object.assign(document.createElement("span"), { textContent: first!.name }),
    );
    if (files.length > 1)
      held.append(Object.assign(document.createElement("b"), { textContent: String(files.length) }));
  };
  const place = (at: Point, isSeen: boolean) => {
    const { left, top } = stage.getBoundingClientRect();
    held.style.translate = `${at.x - left}px ${at.y - top}px`;
    held.classList.toggle("on", isSeen);
  };
  const hide = () => {
    held.classList.remove("on");
    stage.classList.remove("takes");
  };

  /** What the app has given out. */
  let giveUp: (() => void) | undefined;
  demo.onOut = (files) => {
    giveUp?.();
    return new Promise((resolve) => {
      const listening = new AbortController();
      const how = { capture: true, signal: listening.signal };
      const end = (what: "taken" | "nowhere" | "back") => {
        listening.abort();
        giveUp = undefined;
        hide();
        resolve(what);
      };
      giveUp = () => end("back");
      show(files);
      const app = appWindow();
      if (!app) return end("back");
      const placeOf = (e: PointerEvent) => fromApp({ x: e.clientX, y: e.clientY });
      app.addEventListener(
        "pointermove",
        (e) => {
          const at = placeOf(e);
          // In the app it is drawn by the app.
          place(at, !isIn(live.el, at));
          stage.classList.toggle("takes", isOnDesktop(at));
        },
        how,
      );
      app.addEventListener(
        "pointerup",
        (e) => {
          const at = placeOf(e);
          end(isIn(live.el, at) ? "back" : isOnDesktop(at) ? "taken" : "nowhere");
        },
        how,
      );
      app.addEventListener("pointercancel", () => end("back"), how);
      app.addEventListener("keydown", (e) => e.key === "Escape" && end("back"), how);
    });
  };

  let own: { file: File_; from: Point; at: Point; data?: DataTransfer; isOver: boolean; timer?: number } | undefined;
  const tell = (type: "dragenter" | "dragover" | "dragleave" | "drop") => {
    const app = appWindow();
    if (!app || !own?.data) return;
    const { x: clientX, y: clientY } = toApp(own.at);
    const on = app.document.elementFromPoint(clientX, clientY) ?? app.document.body;
    const how = { bubbles: true, cancelable: true, clientX, clientY, dataTransfer: own.data };
    on.dispatchEvent(new app.DragEvent(type, how));
  };
  const lift = () => {
    const { name } = own!.file;
    own!.data = new DataTransfer();
    own!.data.items.add(new File([new Uint8Array(disk.at(`${DESKTOP}/${name}`).bytes ?? 0)], name));
    show([own!.file]);
    own!.timer = window.setInterval(() => own?.isOver && tell("dragover"), AGAIN_MS);
  };
  /** A file of the desktop is dragged, by the visitor or by what shows how it goes. */
  const drag = {
    /** False: there is none. */
    press: (at: Point): boolean => {
      const icon = document
        .elementsFromPoint(at.x, at.y)
        .map((el) => el.closest<HTMLElement>("[data-file]"))
        .find((el) => el && icons.contains(el));
      const name = icon?.dataset.file;
      // A browser is given no folder by a page.
      if (name === undefined || disk.at(`${DESKTOP}/${name}`).folder) return false;
      drag.end(false);
      own = { file: { name, isFolder: false }, from: at, at, isOver: false };
      return true;
    },
    move: (at: Point): void => {
      if (!own) return;
      own.at = at;
      if (!own.data && Math.hypot(at.x - own.from.x, at.y - own.from.y) <= SLOP) return;
      if (!own.data) lift();
      place(at, true);
      const isOver = isIn(live.el, at);
      if (isOver) tell(own.isOver ? "dragover" : "dragenter");
      else if (own.isOver) tell("dragleave");
      own.isOver = isOver;
    },
    end: (isLetGo: boolean): void => {
      if (own?.isOver) tell(isLetGo ? "drop" : "dragleave");
      clearInterval(own?.timer);
      own = undefined;
      hide();
    },
  };
  icons.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || !drag.press({ x: e.clientX, y: e.clientY })) return;
    e.preventDefault();
    // Else the app under it would hear of the mouse.
    icons.setPointerCapture(e.pointerId);
  });
  icons.addEventListener("pointermove", (e) => e.isTrusted && drag.move({ x: e.clientX, y: e.clientY }));
  icons.addEventListener("pointerup", () => drag.end(true));
  icons.addEventListener("pointercancel", () => drag.end(false));
  return { drag, appWindow, toApp, fromApp, isIn };
}
