import type { StickerName } from "../parts/Sticker";
import { $, $$, moves, scrollInto } from "./dom";
import { emptyDesk, landed, screenOf, things, turnDesk, watch } from "./desk";
import { fly } from "./flight";
import { lives, pathOf, turn } from "./frames";
import { add, hide, layerIn, put, readLayers } from "./fly";
import { startLamp } from "./lamp";
import { isSeen, makeWeight, redraw, startLoop, through, wake } from "./loop";
import { back, clamp, ease, middle, mix, part } from "./maths";
import { HAND } from "./parts";
import type { Quad, Rect } from "./quad";

const NARROW = 900;
const isNarrow = () => innerWidth < NARROW;

const bench = $("#bench");
const tabs = $$("[role=tab]");
let shown = 0;
const show = (n: number) => {
  if (n === shown) return;
  shown = n;
  tabs.forEach((tab, i) => {
    tab.setAttribute("aria-selected", String(i === n));
    tab.tabIndex = i === n ? 0 : -1;
  });
  for (const id of ["bench", "bench-phone"]) turn(lives[id]!, tabs[n]!.dataset.t!);
};
/** Where in the scroll each tab is: a press on one goes there, so that both always agree. */
const TAB_AT = [0.16, 0.38, 0.62, 0.88];
/** `isHere`: stay when it is the one that is shown. */
export const goToTab = (n: number, isHere = false) => {
  for (const id of ["bench", "bench-phone"]) turn(lives[id]!, tabs[n]!.dataset.t!, n === shown);
  if (isHere && n === shown) return;
  if (!moves) return show(n);
  scrollInto(bench, TAB_AT[n]!);
};
tabs.forEach((tab, i) => {
  tab.addEventListener("click", () => goToTab(i));
  tab.addEventListener("keydown", ({ key }) => {
    const by = { ArrowRight: 1, ArrowLeft: -1 }[key];
    if (by === undefined) return;
    const n = (i + by + tabs.length) % tabs.length;
    goToTab(n);
    tabs[n]!.focus({ preventScroll: true });
  });
});

/**
 * What comes out of the two screens on the desk, and floats beside the first heading. x, y: from the middle, in halves
 * of the first screen; band: on a phone.
 */
const OUT = {
  globe: { x: -0.79, y: -0.56, size: 118, turn: -14, from: "laptop", band: [-0.8, -30] },
  git: { x: -0.85, y: 0.5, size: 104, turn: 10, from: "laptop", band: [-0.62, 26] },
  swift: { x: 0.85, y: 0.5, size: 108, turn: -9, from: "phone", band: [0.66, 24] },
  kotlin: { x: 0.79, y: -0.56, size: 104, turn: 12, from: "phone", band: [0.82, -30] },
  terminal: { x: -0.95, y: -0.03, size: 88, turn: 8, from: "laptop", band: null },
  folder: { x: 0.95, y: -0.03, size: 92, turn: -9, from: "phone", band: null },
} satisfies Partial<Record<StickerName, object>>;
type IsOut = keyof typeof OUT;
const FLOATING = Object.keys(OUT) as IsOut[];
/**
 * The stickers around the last heading. x, y: from the middle, in halves of the screen. size: at 1440 px.
 * band: on a phone they lie in two bands, so far above what is written, and so far under it.
 */
const RING = {
  globe: { x: -0.79, y: -0.52, size: 120, turn: -14, band: [-0.76, -40] },
  git: { x: 0.79, y: -0.52, size: 112, turn: 12, band: [0.76, -40] },
  swift: { x: 0.62, y: 0.6, size: 118, turn: 9, band: [0.7, 54] },
  laptop: { x: -0.62, y: 0.6, size: 150, turn: -9, band: [-0.7, 54] },
  server: { x: -0.94, y: 0.08, size: 104, turn: 7, band: [-0.24, 46] },
  mini: { x: 0.94, y: 0.08, size: 112, turn: -8, band: [0.24, 50] },
  terminal: { x: -0.4, y: -0.9, size: 96, turn: 8, band: [-0.27, -62] },
  folder: { x: 0.4, y: -0.9, size: 100, turn: -9, band: [0.27, -62] },
  key: { x: -0.88, y: 0.86, size: 84, turn: 16, band: [-0.36, 108] },
  plug: { x: 0.9, y: 0.86, size: 84, turn: -14, band: [0.32, 110] },
} satisfies Partial<Record<StickerName, object>>;
type InRing = keyof typeof RING;
const NAMES = Object.keys(RING) as InRing[];
const PCS = ["laptop", "server", "mini"] as const;

export function startScroll() {
  const [hero, end, home] = [$("#hero"), $("#end"), $("#desktop")];
  const [pcs, names, board] = [$("#computers"), $(".names"), $(".board")];
  const away = $("#away");
  const [far, desk] = [$(".far"), $(".desk-view")];
  const phone = $(".phone", far);
  const glass = $(".stack", phone);
  const belts = $$(".belt div");
  const belt = $(".belt");
  const steps = $$(".steps li");
  const [starts, ends] = [$$("[data-from]"), $$(".board [data-to]")];

  for (const name of FLOATING) add(name, name);
  for (const name of NAMES) add(`end-${name}`, name);
  let born = Infinity;
  void landed.then(() => (born = performance.now()));
  const overBoard = layerIn($(".pin", pcs));
  for (const name of PCS) add(`pc-${name}`, name, overBoard);

  let step = 0;
  const pointer = { x: 0, y: 0 };
  const lamps = [startLamp(hero), startLamp(end)];
  const lean = { x: 0, y: 0 };
  window.addEventListener(
    "pointermove",
    (e) => {
      if (e.pointerType !== "mouse") return;
      pointer.x = e.clientX / innerWidth - 0.5;
      pointer.y = e.clientY / innerHeight - 0.5;
      wake();
    },
    { passive: true },
  );

  type Words = { box: DOMRect; above: number; under: number };
  const read = (words: HTMLElement): Words => ({
    box: words.getBoundingClientRect(),
    above: $("h1,h2", words).getBoundingClientRect().top,
    under: words.lastElementChild!.getBoundingClientRect().bottom,
  });
  /** Draws the stickers of the heading that is seen again, where nothing but they moves: it asks the page nothing. */
  let rest: ((now: number) => void) | null = null;
  let rested = 0;

  /** `arrive`: how far the nth has come from outside. */
  function ring({ box, above, under }: Words, now: number, arrive: (n: number) => number) {
    const narrow = isNarrow();
    const [cx, cy] = middle(box);
    const halfW = Math.min(innerWidth / 2, 820);
    const halfH = Math.min(box.height, innerHeight) / 2;
    const k = narrow ? 0.56 : clamp(Math.min(innerWidth / 1440, innerHeight / 860), 0.7, 1.15);
    NAMES.forEach((name, n) => {
      const { x, y, size, turn, band } = RING[name];
      const [bandX, bandY] = band as [number, number];
      const here = clamp(arrive(n));
      const depth = 0.5 + size / 150;
      const bob = Math.sin(now / 1100 + n * 1.7) * 5;
      const side = n % 2 ? 1 : -1;
      let X = cx + (narrow ? bandX * halfW : x * halfW * 0.93) + lean.x * 46 * depth;
      let Y = narrow
        ? (bandY < 0 ? above : under) + bandY + bob * 0.6
        : cy + y * halfH * 0.92 + bob + lean.y * 36 * depth;
      // In a low window the upper ones would lie on the words.
      if (!narrow && y < -0.7) Y = Math.min(Y, above - (size * k) / 2 - 14);
      X = mix(cx + (X - cx) * 2.6, X, here);
      if (!narrow) Y = mix(cy + (Y - cy) * 1.9, Y, here);
      const R = turn + Math.sin(now / 1500 + n) * 2.5 + (1 - here) * 220 * side;
      put(`end-${name}`, X, Y, size * k * Math.max(0, back(here)), R);
    });
  }

  /** What of an element is its screen, in px from its own corner. */
  const partOf = (el: HTMLElement, inner = el): Rect => {
    const rect = { x: 0, y: 0, w: inner.offsetWidth, h: inner.offsetHeight };
    for (let one = inner; one !== el; one = one.offsetParent as HTMLElement) {
      rect.x += one.offsetLeft;
      rect.y += one.offsetTop;
    }
    return rect;
  };

  /** Takes the phone from the hand of the small computer to where it belongs. */
  function takeOut(t: number) {
    const isThere = t >= 1;
    phone.classList.toggle("flying", !isThere);
    phone.style.visibility = t <= 0 ? "hidden" : "";
    // Another picture is on the one on the desk: this one comes over it before it leaves.
    phone.style.opacity = isThere ? "" : String(part(t, 0, 0.04));
    phone.style.willChange = isThere ? "" : "transform";
    if (isThere || t <= 0) return void (phone.style.transform = "");
    const at = far.getBoundingClientRect();
    const place = { x: at.left + phone.offsetLeft, y: at.top + phone.offsetTop };
    phone.style.transform = fly(partOf(phone, glass), place, screenOf("phone"), things.getBoundingClientRect(), t);
  }

  /** How far the phone has come from the desk. */
  let out = 0;
  const weigh = makeWeight(110);

  /** The first screen, and the phone that leaves its desk and shows the desktop of the computer at home. */
  function drawOut(box: DOMRect, now: number) {
    const h = innerHeight;
    rest = null;
    readLayers();
    out = weigh(part(h - box.top, 0, h * 0.94), now);
    const screens = { laptop: screenOf("laptop"), phone: screenOf("phone") };
    takeOut(out);
    if (out > 0.03 && out < 0.9) watch(phone);
    emptyDesk(part(out, 0.036, 0.05));
    // It leaves in the blue of the one on the desk, and has its own frame when it is there.
    phone.style.setProperty("--case", String(1 - part(out, 0.12, 0.55)));
    if (out >= 1) return FLOATING.forEach(hide);

    const narrow = isNarrow();
    const words = hero.getBoundingClientRect();
    const { top: deskTop, width: deskW } = desk.getBoundingClientRect();
    const [cx, cy] = middle(words);
    const halfW = Math.min(innerWidth / 2, 800);
    const halfH = Math.min(words.height, h) / 2;
    const k = narrow ? 0.46 : clamp(Math.min(innerWidth / 1440, h / 860), 0.7, 1.15);
    const leave = out;
    rest = (now) =>
      FLOATING.forEach((name, n) => {
        const { x, y, size, turn, from, band } = OUT[name];
        const here = part((now - born - n * 80) / 760, 0, 1);
        if ((narrow && !band) || !here) return hide(name);
        const side = x < 0 ? -1 : 1;
        const depth = 0.5 + size / 150;
        const bob = Math.sin(now / 1100 + n * 1.7) * 5;
        const [[x0, y0], , [x2, y2]] = screens[from as keyof typeof screens] as [Quad[0], Quad[0], Quad[0]];
        let X = cx + (narrow ? band![0]! : x * 0.94) * halfW + lean.x * 46 * depth;
        let Y = narrow ? deskTop + band![1]! + bob * 0.6 : cy + y * halfH + bob + lean.y * 36 * depth;
        // Where there is no room for the lower ones beside the desk, they are over it.
        if (!narrow && y > 0.3 && Math.abs(x) * 0.94 * halfW < (deskW + size * k) / 2) Y = Math.min(Y, deskTop + bob);
        let Z = size * k * mix(0.12, 1, Math.max(0, back(here)));
        let R = turn + Math.sin(now / 1500 + n) * 2.5;
        if (here < 1) {
          const q = back(here);
          X = mix((x0 + x2) / 2, X, q);
          Y = mix((y0 + y2) / 2, Y, q) - Math.sin(here * Math.PI) * 70 * k;
          R += (1 - ease(here)) * -260 * side;
        }
        if (leave > 0) {
          const away = leave * leave;
          X += x * away * innerWidth * 0.55;
          Y -= away * h * (0.15 + depth * 0.35);
          R += leave * 130 * side;
        }
        put(name, X, Y, Z, R);
      });
    rest(now);
  }

  /** The tabs beside a chat, one after the other. */
  function drawBench(box: DOMRect) {
    if (!isSeen(box)) return;
    const p = through(box);
    show(p < 0.27 ? 0 : p < 0.5 ? 1 : p < 0.75 ? 2 : 3);
  }

  /** Three computers find their places. */
  function drawComputers(box: DOMRect) {
    if (!isSeen(box)) return PCS.forEach((name) => hide(`pc-${name}`));
    const p = through(box);
    const up = ease(part(p, 0.18, 0.62));
    const narrow = isNarrow();
    const fade = String(1 - part(p, 0.2, 0.38));
    names.style.opacity = narrow ? "1" : fade;
    names.style.transform = narrow ? "" : `translate3d(0,${-up * 18}vh,0)`;
    names.style.visibility = !narrow && p > 0.4 ? "hidden" : "visible";
    for (const one of $$(".row div,.lead", names)) one.style.opacity = narrow ? fade : "1";
    board.style.transform = `translate3d(0,${mix(105, 0, up)}vh,0) rotate(${mix(-7, 0, up)}deg)`;
    const overview = lives.overview!;
    // They mark the computers' pictures, so they are there only while those are.
    const isThere = !overview.isUsed && /(overview|\/)$/.test(pathOf(overview) ?? "/overview");
    PCS.forEach((name, n) => {
      const g = ease(part(p, 0.2 + n * 0.05, 0.62 + n * 0.06));
      const [ax, ay, aw] = middle(starts[n]!.getBoundingClientRect());
      const [bx, by, bw] = middle(ends[n]!.getBoundingClientRect());
      const pop = back(part(-box.top / innerHeight, -0.55 + n * 0.1, -0.2 + n * 0.1));
      const land = 1 + Math.sin(part(p, 0.62 + n * 0.06, 0.74 + n * 0.06) * Math.PI) * 0.35;
      const lift = Math.sin(g * Math.PI) * innerHeight * (narrow ? 0.015 : 0.16);
      const size = g < 1 || isThere ? mix(aw * pop, bw * 1.15, g) * land : 0;
      put(`pc-${name}`, mix(ax, bx, g), mix(ay, by, g) - lift, size, 360 * g + [-6, 4, -4][n]!);
    });
  }

  function drawAway(box: DOMRect) {
    if (!isSeen(box)) return;
    const n = clamp(Math.floor(through(box) * HAND.length), 0, HAND.length - 1);
    if (n === step) return;
    step = n;
    steps.forEach((one, i) => one.classList.toggle("on", i === n));
    turn(lives.hand!, HAND[n]!);
  }

  function drawBelt(box: DOMRect) {
    if (!isSeen(box)) return;
    const t = ((innerHeight - box.top) / (innerHeight + box.height)) * 42;
    belts[0]!.style.transform = `translate3d(${-t}%,0,0)`;
    belts[1]!.style.transform = `translate3d(${t - 46}%,0,0)`;
  }

  /** The last heading, and the stickers around it. */
  function drawEnd(box: DOMRect) {
    const h = innerHeight;
    if (box.top >= h) return NAMES.forEach((name) => hide(`end-${name}`));
    readLayers();
    const last = read(end);
    rest = (now) => ring(last, now, (n) => part((h - box.top) / h, 0.25 + n * 0.03, 0.7 + n * 0.03));
    rest(performance.now());
  }

  /** The stickers around the two headings never rest while they are seen. Everything else moves with the scroll. */
  function between(now: number): boolean {
    const [dx, dy] = [pointer.x - lean.x, pointer.y - lean.y];
    const isLeaning = Math.abs(dx) + Math.abs(dy) > 0.002;
    // 60 pictures a second are enough for them, also on a screen that has 120.
    const since = now - rested;
    if (since < 12 && !isLeaning) return true;
    rested = now;
    const by = 1 - Math.exp(-Math.min(since, 50) / 230);
    lean.x += dx * by;
    lean.y += dy * by;
    const isLit = lamps.map((lamp) => lamp(since)).includes(true);
    if (isLeaning && out < 1) {
      turnDesk(lean.x, lean.y);
      // What is on its way out of a screen goes with it.
      if (out > 0) redraw();
    }
    rest?.(now);
    return isLeaning || isLit || rest !== null;
  }
  startLoop(
    [
      { el: home, draw: drawOut },
      { el: pcs, draw: drawComputers },
      { el: bench, draw: drawBench },
      { el: away, draw: drawAway },
      { el: belt, draw: drawBelt },
      // Last: the first one forgets which heading it was.
      { el: end, draw: drawEnd },
    ],
    between,
  );

  steps.forEach((one, n) =>
    $("button", one).addEventListener("click", () => scrollInto(away, (n + 0.5) / steps.length)),
  );
}
