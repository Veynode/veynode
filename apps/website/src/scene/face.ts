import { clamp } from "./maths";

/** How far the eyes go, in parts of the face's picture. */
const REACH = { x: 0.048, y: 0.085 };
const BLINK_MS = 130;
/** Where it looks when nothing happens, x and y from -1 to 1. */
const GLANCES: [x: number, y: number][] = [
  [0, 0],
  [-1, -0.2],
  [0, 0],
  [1, 0.2],
  [0, -0.7],
];

/** The face of the small computer: `.face` in styles.css. */
export function makeFace(face: HTMLElement) {
  let looked = 0;
  let calm: ReturnType<typeof setTimeout> | undefined;
  const lookAt = (x: number, y: number) => {
    face.style.setProperty("--x", `${(x * REACH.x * 100).toFixed(2)}%`);
    face.style.setProperty("--y", `${(y * REACH.y * 100).toFixed(2)}%`);
  };
  return {
    /** Looks to a place on the person's screen, in px. */
    lookTo: (x: number, y: number) => {
      looked = performance.now();
      const { left, top, width, height } = face.getBoundingClientRect();
      const [dx, dy] = [x - left - width / 2, y - top - height / 2];
      lookAt(clamp(dx / (innerWidth * 0.32), -1, 1), clamp(dy / (innerHeight * 0.42), -1, 0.3));
    },
    beGlad: (ms: number) => {
      clearTimeout(calm);
      face.classList.add("glad");
      calm = setTimeout(() => face.classList.remove("glad"), ms);
    },
    /** By itself it blinks, and looks around when there has been nothing to look at for a while. */
    live: (isSeen: () => boolean) => {
      let glance = 0;
      const next = () => {
        if (isSeen() && !document.hidden) {
          face.classList.add("blink");
          setTimeout(() => face.classList.remove("blink"), BLINK_MS);
          if (performance.now() - looked > 4000) lookAt(...GLANCES[(glance = (glance + 1) % GLANCES.length)]!);
        }
        setTimeout(next, 2300 + Math.random() * 2600);
      };
      setTimeout(next, 1400);
    },
  };
}
