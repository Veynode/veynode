/**
 * How a page moves: the spring of iOS's own pages, measured frame by frame on iOS 27 (within 2px of 402). It comes to
 * rest without going past its place, and goes on at the speed a finger let go with.
 *
 * Places are shares of a page's width: 0 where the page lies on the screen, 1 just out of it.
 */
const RESPONSE = 0.21;
const DAMPING = 1.2;
/** Closer than this is at rest: a third of a pixel on a phone. */
const REST = 0.0008;
const FRAME = 1 / 60;

export interface Move {
  /** Milliseconds until it rests. */
  readonly duration: number;
  /** Where it is, and how fast in widths a second, so many milliseconds after it began. */
  at(ms: number): { readonly place: number; readonly speed: number };
}

export function springTo(from: number, to: number, speed = 0): Move {
  const pull = (2 * Math.PI) / RESPONSE;
  const root = Math.sqrt(DAMPING * DAMPING - 1);
  const slow = -pull * (DAMPING - root);
  const fast = -pull * (DAMPING + root);
  const away = from - to;
  const b = (speed - slow * away) / (fast - slow);
  const a = away - b;
  // A hard flick would carry it past its place: a page stops there.
  const side = Math.sign(away);
  const left = (t: number): number => {
    const x = a * Math.exp(slow * t) + b * Math.exp(fast * t);
    return x * side < 0 ? 0 : x;
  };
  let end = 0;
  while (away !== 0 && end < 1 && Math.abs(left(end)) > REST) end += FRAME;
  const count = Math.max(1, Math.round(end / FRAME));
  return {
    duration: count * FRAME * 1000,
    at: (ms) => {
      const t = Math.max(0, ms) / 1000;
      const x = left(t);
      if (t >= count * FRAME || x === 0) return { place: to, speed: 0 };
      return { place: to + x, speed: a * slow * Math.exp(slow * t) + b * fast * Math.exp(fast * t) };
    },
  };
}

/** Where it is at each sixtieth of a second, from `ms` after it began until it rests. */
export function placesFrom(move: Move, ms: number): readonly number[] {
  const count = Math.max(1, Math.round((move.duration - ms) / 1000 / FRAME));
  return Array.from({ length: count + 1 }, (_, i) => move.at(ms + ((move.duration - ms) * i) / count).place);
}

/** Whether a finger that lets go here, at this speed in widths a second, sends the page off: where it would roll to. */
export const goesOn = (place: number, speed: number): boolean => place + speed / 2 > 0.5;
