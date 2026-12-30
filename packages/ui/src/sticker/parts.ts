/**
 * The parts of a drawing that do something: each a class of `actions.css`, which plays it once when its sticker is
 * pointed at or pressed. Without that class a part is drawn as it is.
 */

/** `origin`: what it turns or grows from, in the drawing's 64 units. `v`: what the keyframes read, and `--d`, a delay. */
export const a = (kind: string, inner: string, origin = "32px 32px", v = "") =>
  `<g class="a ${kind}" style="transform-origin:${origin};${v}">${inner}</g>`

/** A line that is drawn again. */
export const draw = (d: string, ink: string, width = 3, delay = 0) =>
  `<path class="a draw" pathLength="1" d="${d}" fill="none" stroke="${ink}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" style="--d:${delay}ms"/>`

export const dot = (x: number, y: number, r: number, fill: string) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`

/** A short highlight, never one with a corner. */
export const shine = (d: string, opacity = 0.55) =>
  `<path d="${d}" fill="none" stroke="#fff" stroke-opacity="${opacity}" stroke-width="2.7" stroke-linecap="round"/>`
