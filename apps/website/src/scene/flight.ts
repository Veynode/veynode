import { ease, mix, part } from "./maths";
import { layOn, quadOf, type Quad, type Rect } from "./quad";

/** A turn in the room, as a quaternion: w, and the axis. x to the right, y down, z away from the one who looks. */
type Turn = [w: number, x: number, y: number, z: number];
/** How the two screens stand on the desk: worked out from its picture by apps/mockup/brand/key/poses.py. */
export const STANDS = {
  laptop: [0.9877, -0.0518, -0.144, -0.0332],
  phone: [0.9897, -0.0341, 0.1363, 0.0289],
} satisfies Record<string, Turn>;
/** How far the one who looks is from the desk, in widths of its picture, and the middle of their view in it. */
const LENS = 75 / 36;
export const EYE = { x: 0.5, y: 0.171 };

const RAD = Math.PI / 180;
const unit = (q: Turn): Turn => q.map((v) => v / Math.hypot(...q)) as Turn;
/** From how it stands to facing the one who looks. */
const facing = ([w, x, y, z]: Turn, t: number): Turn => {
  const half = Math.acos(Math.min(1, w));
  const k = half < 1e-4 ? 1 - t : Math.sin(half * (1 - t)) / Math.sin(half);
  return [Math.cos(half * (1 - t)), x * k, y * k, z * k];
};
/** `b`, and then `a`. */
const after = ([a, b, c, d]: Turn, [e, f, g, h]: Turn): Turn => [
  a * e - b * f - c * g - d * h,
  a * f + b * e + c * h - d * g,
  a * g - b * h + c * e + d * f,
  a * h + b * g - c * f + d * e,
];

type Pose = { x: number; y: number; scale: number; turn: Turn };
type View = { x: number; y: number; far: number };

/** Where the corners of something flat and stiff, w wide and h high, are seen. */
export function seen({ x, y, scale, turn }: Pose, w: number, h: number, view: View): Quad {
  const [a, b, c, d] = unit(turn);
  const depth = view.far / scale;
  const [X, Y] = [(x - view.x) / scale, (y - view.y) / scale];
  return quadOf({ x: -w / 2, y: -h / 2, w, h }).map(([u, v]) => {
    const px = X + (1 - 2 * (c * c + d * d)) * u + 2 * (b * c - a * d) * v;
    const py = Y + 2 * (b * c + a * d) * u + (1 - 2 * (b * b + d * d)) * v;
    const pz = depth + 2 * (b * d - a * c) * u + 2 * (c * d + a * b) * v;
    return [view.x + (view.far * px) / pz, view.y + (view.far * py) / pz];
  });
}

/** Where the diagonals cross: the middle of something flat, however it is turned. */
const middleOf = ([p, q, r, s]: Quad): Quad[number] => {
  const [ax, ay, bx, by] = [r![0] - p![0], r![1] - p![1], s![0] - q![0], s![1] - q![1]];
  const t = ((q![0] - p![0]) * by - (q![1] - p![1]) * bx) / (ax * by - ay * bx);
  return [p![0] + ax * t, p![1] + ay * t];
};
const size = ([p, q, r, s]: Quad) =>
  Math.sqrt(Math.abs((r![0] - p![0]) * (s![1] - q![1]) - (r![1] - p![1]) * (s![0] - q![0])) / 2);

/**
 * The transform of something on its way from a screen on the desk to its place in the page. It is stiff: it only turns,
 * comes nearer and moves. `part`: what of it is its screen, in px from its own corner, and `home` where that corner is on
 * the person's screen. `from`: the screen on the desk. t: from 0 to 1.
 */
export function fly(
  name: keyof typeof STANDS,
  own: Rect,
  home: { x: number; y: number },
  from: Quad,
  desk: DOMRect,
  t: number,
): string {
  const { w, h } = own;
  const [startX, startY] = middleOf(from);
  const [endX, endY] = [home.x + own.x + w / 2, home.y + own.y + h / 2];
  const go = ease(part(t, 0.04, 1));
  const swing = Math.sin(go * Math.PI);
  const eye = { x: desk.left + desk.width * EYE.x, y: desk.top + desk.height * EYE.y, far: desk.width * LENS };
  const start = size(from) / Math.sqrt(w * h);
  const stand = STANDS[name] as Turn;
  // As it is turned it looks smaller than it is.
  const flat = size(seen({ x: startX, y: startY, scale: start, turn: stand }, w, h, eye)) / Math.sqrt(w * h);
  const first = { x: startX, y: startY, scale: (start * start) / flat, turn: stand };
  const side = name === "phone" ? 1 : -1;
  const pose: Pose = {
    x: mix(startX, endX, go) + side * swing * innerWidth * 0.012,
    y: mix(startY, endY, go) - swing * innerHeight * 0.035,
    // What comes nearer at an even pace grows so.
    scale: first.scale ** (1 - go),
    // It faces the one who looks soon, and leans back a little as long as it moves.
    turn: after(
      after(
        [Math.cos(swing * 5 * RAD), Math.sin(swing * 5 * RAD), 0, 0],
        [Math.cos(swing * 1.6 * RAD), 0, 0, side * Math.sin(swing * 1.6 * RAD)],
      ),
      facing(stand, ease(part(t, 0.04, 0.8))),
    ),
  };
  const view = { x: mix(eye.x, pose.x, go), y: mix(eye.y, pose.y, go), far: eye.far };
  // The desk itself is turned a little with the mouse: what that makes goes away on the way.
  const was = seen(first, w, h, eye);
  const now = seen(pose, w, h, view).map(([x, y], n) => [
    x + (from[n]![0] - was[n]![0]) * (1 - go) - home.x,
    y + (from[n]![1] - was[n]![1]) * (1 - go) - home.y,
  ]) as Quad;
  return layOn(own, now);
}
