import { $, $$, moves, touch } from "./dom";
import { clamp } from "./maths";
import type { Quad } from "./quad";

/** How far the eyes go, in parts of the face's picture. */
const REACH = { x: 0.048, y: 0.085 };
const HAPPY_MS = 1700;
const BLINK_MS = 130;

export const things = $(".desk-things");
const face = $(".face", things);
const corners = { laptop: $$(".t-laptop b", things), phone: $$(".t-phone b", things) };

/** Where a screen on the desk is now, on the person's screen. */
export const screenOf = (name: keyof typeof corners): Quad =>
  corners[name].map((one) => {
    const { left, top } = one.getBoundingClientRect();
    return [left, top];
  });

let haveLanded = () => {};
/** The laptop and the phone stand on the desk, and what is in them can come out. */
export const landed = new Promise<void>((done) => (haveLanded = done));

/** The app and the phone are there once, not twice: when they have left, the hand and the laptop's screen are empty. */
export const emptyDesk = (gone: number) => things.style.setProperty("--gone", gone.toFixed(3));

/** How far the eyes are turned, x and y from -1 to 1. */
const lookAt = (x: number, y: number) => {
  face.style.setProperty("--x", `${(x * REACH.x * 100).toFixed(2)}%`);
  face.style.setProperty("--y", `${(y * REACH.y * 100).toFixed(2)}%`);
};
let looked = 0;
const lookTo = (x: number, y: number) => {
  looked = performance.now();
  const { left, top, width, height } = face.getBoundingClientRect();
  const [dx, dy] = [x - left - width / 2, y - top - height / 2];
  lookAt(clamp(dx / (innerWidth * 0.32), -1, 1), clamp(dy / (innerHeight * 0.42), -1, 0.3));
};
/** It looks after something that leaves. */
export const watch = (one: HTMLElement) => {
  const { left, top, width, height } = one.getBoundingClientRect();
  lookTo(left + width / 2, top + height / 2);
};

/** Turns the desk a little, x and y from -0.5 to 0.5: what is in front moves more than what is behind. */
export const turnDesk = (x: number, y: number) => {
  const [down, across] = [-y * 9, x * 15];
  things.style.transform = `perspective(1300px) rotateX(${down.toFixed(3)}deg) rotateY(${across.toFixed(3)}deg)`;
  // The shadows lie behind everything, and stay under what they belong to.
  things.style.setProperty("--across", Math.sin((across * Math.PI) / 180).toFixed(5));
  things.style.setProperty("--down", Math.sin((-down * Math.PI) / 180).toFixed(5));
};

/** The small computer looks at the mouse, blinks, and is glad when somebody takes the command. */
export function startDesk() {
  let calm: ReturnType<typeof setTimeout> | undefined;
  const beGlad = (ms = HAPPY_MS) => {
    clearTimeout(calm);
    face.classList.add("glad");
    calm = setTimeout(() => face.classList.remove("glad"), ms);
  };
  for (const button of $$("[data-copy]", $("#hero"))) button.addEventListener("click", () => beGlad());
  things.addEventListener("click", () => beGlad());
  if (!moves) return;

  // The script beside the desk lets them fall as their pictures come. What is touched hops, once it has landed.
  for (const thing of $$(".thing,.shade", things)) {
    const land = () => {
      thing.classList.add("there");
      if ($$(".thing:is(.t-laptop, .t-phone).there", things).length === 2) haveLanded();
    };
    // It may have landed before the script came.
    const falls = $("i", thing).getAnimations();
    if (thing.classList.contains("in") && falls.every(({ playState }) => playState === "finished")) land();
    else thing.addEventListener("animationend", land, { once: true });
    if (thing.matches(".shade")) continue;
    // The small one and the phone in its hand hop together.
    const all = thing.matches(".t-figure,.t-phone") ? $$(".t-figure,.t-phone", things) : [thing];
    const hop = () => all.forEach((one) => one.classList.add("hop"));
    thing.addEventListener("pointerenter", hop);
    thing.addEventListener("click", hop);
    thing.addEventListener("animationend", (e) => e.animationName === "desk-hop" && thing.classList.remove("hop"));
  }

  let isSeen = true;
  new IntersectionObserver(([entry]) => (isSeen = entry!.isIntersecting)).observe(things);

  if (!touch) {
    let asked = 0;
    window.addEventListener(
      "pointermove",
      ({ clientX, clientY, pointerType }) => {
        if (pointerType !== "mouse" || !isSeen || asked) return;
        asked = requestAnimationFrame(() => {
          asked = 0;
          lookTo(clientX, clientY);
        });
      },
      { passive: true },
    );
  }

  /** By itself it blinks, and looks around when there has been no mouse for a while. */
  const GLANCES: [x: number, y: number][] = [
    [0, 0],
    [-1, -0.2],
    [0, 0],
    [1, 0.2],
    [0, -0.7],
  ];
  let glance = 0;
  const live = () => {
    if (isSeen && !document.hidden) {
      face.classList.add("blink");
      setTimeout(() => face.classList.remove("blink"), BLINK_MS);
      if (performance.now() - looked > 4000) lookAt(...GLANCES[(glance = (glance + 1) % GLANCES.length)]!);
    }
    setTimeout(live, 2300 + Math.random() * 2600);
  };
  setTimeout(live, 1400);
}
