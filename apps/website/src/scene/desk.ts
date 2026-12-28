import { $, $$, moves, touch } from "./dom";
import { makeFace } from "./face";
import type { Quad } from "./quad";

const HAPPY_MS = 1700;

export const things = $(".desk-things");
const face = makeFace($(".face", things));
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

/** It looks after something that leaves. */
export const watch = (one: HTMLElement) => {
  const { left, top, width, height } = one.getBoundingClientRect();
  face.lookTo(left + width / 2, top + height / 2);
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
  for (const button of $$("[data-copy]", $("#hero"))) button.addEventListener("click", () => face.beGlad(HAPPY_MS));
  things.addEventListener("click", () => face.beGlad(HAPPY_MS));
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
          face.lookTo(clientX, clientY);
        });
      },
      { passive: true },
    );
  }

  face.live(() => isSeen);
}
