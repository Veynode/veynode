import { demo } from "../node/node";
import { $, $$ } from "./dom";
import { makeFace } from "./face";
import { isSeen, makeWeight } from "./loop";
import { ease, mix, part } from "./maths";
import { layOn, type Quad } from "./quad";

/** The computer that stays at home, as the demo names it, and its place in `demo.screen`. */
const [KEY, SCREEN] = ["mini", 1];
const GLAD_MS = 700;

const room = $(".room");
const phone = $(".far .phone");
const lit = $(".lit", room);
const canvas = $<HTMLCanvasElement>("canvas", lit);
const arrow = $(".arrow", lit);
const face = makeFace($(".face", room));

/** The phone is taken from the table and held up. It has a weight: it comes a little after the scroll. */
const weigh = makeWeight(130);
export function drawDesktop(box: DOMRect, now: number) {
  if (!isSeen(box)) return;
  const seen = (innerHeight - room.getBoundingClientRect().top) / room.offsetHeight;
  const at = ease(weigh(part(seen, 0.3, 0.85), now));
  phone.style.transform =
    at === 1
      ? ""
      : `perspective(1500px) translateY(${mix(64, 0, at)}%) rotateX(${mix(46, 0, at)}deg) rotateZ(${mix(-9, 0, at)}deg)`;
}

/**
 * The screen of the computer is the same desktop that the phone shows: the page paints it itself, and lays it on the
 * picture. What the finger does on the phone is seen on both.
 */
export function startDesktop() {
  let isNear = false;
  let isStale = true;
  let asked = 0;
  const paint = () => {
    asked = 0;
    if (isStale) {
      isStale = false;
      const c = canvas.getContext("2d")!;
      c.imageSmoothingQuality = "high";
      c.drawImage(demo.screen(SCREEN), 0, 0, canvas.width, canvas.height);
    }
    const { x, y } = demo.pointer(KEY);
    arrow.style.transform = `translate(${x * lit.offsetWidth}px,${y * lit.offsetHeight}px)`;
    const { left, top } = arrow.getBoundingClientRect();
    face.lookTo(left, top);
  };
  const ask = () => {
    if (isNear) asked ||= requestAnimationFrame(paint);
  };
  const lay = () => {
    const { left, top } = room.getBoundingClientRect();
    const corners = $$("b", room).map((one) => {
      const box = one.getBoundingClientRect();
      return [box.left - left, box.top - top];
    }) as Quad;
    const w = corners[1]![0] - corners[0]![0];
    const h = w / 1.6;
    Object.assign(lit.style, { width: `${w}px`, height: `${h}px` });
    lit.style.transform = layOn({ x: 0, y: 0, w, h }, corners);
    canvas.width = Math.min(1920, Math.round(w * devicePixelRatio));
    canvas.height = canvas.width / 1.6;
    isStale = true;
    ask();
  };

  let isAwake = false;
  const wake = () => {
    isAwake = true;
    new ResizeObserver(lay).observe(room);
    demo.look(KEY, (what) => {
      if (what === "paint") {
        isStale = true;
        lit.classList.add("on");
      }
      if (what === "press") {
        face.beGlad(GLAD_MS);
        arrow.classList.remove("press");
        void arrow.offsetWidth;
        arrow.classList.add("press");
      }
      ask();
    });
    face.live(() => isNear);
  };
  new IntersectionObserver(
    ([entry]) => {
      isNear = entry!.isIntersecting;
      if (isNear && !isAwake) wake();
      ask();
    },
    { rootMargin: "40% 0px" },
  ).observe(room);
}
