import type { Dial, Line, LineEvents } from "./ways";

/**
 * So many together. Four were too few for a screen where one packet in a hundred is lost, and eight no better than six.
 * More would also take too much from others in the same network.
 */
const MOST = 6;
/** Versions up to 0.2.12 open only so many, and the rest is not waited for. */
const LEAST = 4;
/**
 * What is so small goes on two of them, and the first one counts: a word that a picture has come costs nothing, and the
 * next pictures wait for it. Those older versions do not expect that.
 */
const LITTLE = 200;
/** With more than one a message goes in pieces that fit in a packet each, or a lost one would hold up a long piece. */
const PIECE = 1150;
/** So long they need to get up to speed. */
const WIDENS_MS = 4000;
/** `[u32 number][u8 whether the message ends with it]` */
const HEAD = 5;

type Said = { nth: number; message: unknown } | "wide";

/**
 * One line made of several. WebRTC halves its speed at each lost packet, so where some are always lost several together
 * are as much faster as there are. It begins with one, and gets the others once it is told to be `wide`: in a good
 * network they would only cost something. When one of them breaks all of it does, and `Ways` sends again what is missing.
 *
 * `more`: opens the others.
 */
export const wide =
  (dial: Dial, more: Dial): Dial =>
  (on, starts) => {
    const all: { line?: Line; isOpen: boolean; hasFailed?: boolean }[] = [];
    let widened: number | undefined;
    /** What is to be told once each of the others is open, or could not be. */
    let whenWide: (() => void) | undefined;
    let isClosed = false;
    let sent = 0;
    let turn = 0;
    /** Pieces that came before one that has to be first, by their number. */
    const early = new Map<number, Uint8Array>();
    let next = 0;
    let parts: Uint8Array[] = [];

    const hear = (piece: Uint8Array) => {
      const nth = new DataView(piece.buffer, piece.byteOffset, piece.byteLength).getUint32(0);
      if (nth < next) return;
      early.set(nth, piece);
      for (let one = early.get(next); one && !isClosed; one = early.get(next)) {
        early.delete(next++);
        parts.push(one.subarray(HEAD));
        if (one[4] === 0) continue;
        const [first] = parts;
        const message = parts.length === 1 ? first! : joined(parts);
        parts = [];
        on.hear(message);
      }
    };
    const isDone = () => {
      if (isClosed || all.length < LEAST || !all.every(({ isOpen, hasFailed }) => isOpen || hasFailed)) return;
      const then = whenWide;
      whenWide = undefined;
      then?.();
    };
    const open = (nth: number, first = false) => {
      if (all[nth] || nth >= MOST) return;
      const one: (typeof all)[number] = { isOpen: false };
      all[nth] = one;
      const events: LineEvents = {
        ...on,
        signal: (message) => on.signal({ nth, message } satisfies Said),
        hear,
        open: () => {
          one.isOpen = true;
          if (first) on.open();
          isDone();
        },
        // The first one goes on without another that could not open.
        closed: () => {
          if (first || one.isOpen) return on.closed();
          one.hasFailed = true;
          isDone();
        },
      };
      try {
        one.line = (first ? dial : more)(events, starts);
        if (isClosed) one.line.close("done");
      } catch (error) {
        if (first) throw error;
        one.hasFailed = true;
        isDone();
      }
    };
    const widen = (then?: () => void) => {
      if (isClosed) return false;
      const now = performance.now();
      if (widened !== undefined) return now - widened < WIDENS_MS;
      widened = now;
      whenWide = then;
      if (!starts) on.signal("wide" satisfies Said);
      else for (let nth = 1; nth < MOST; nth++) open(nth);
      return true;
    };
    /** The one with the least before it, and each in turn. */
    const best = () => {
      let found: Line | undefined;
      let least = Infinity;
      turn++;
      for (let at = 0; at < all.length; at++) {
        const { line, isOpen } = all[(turn + at) % all.length]!;
        if (!line || !isOpen) continue;
        const waits = line.waits?.() ?? 0;
        if (waits >= least) continue;
        [found, least] = [line, waits];
      }
      if (!found) throw new Error("The line is closed");
      return found;
    };
    open(0, true);
    return {
      signal: (said) => {
        if (said === "wide") return void widen();
        const { nth, message } = said as Exclude<Said, "wide">;
        if (!Number.isInteger(nth) || nth < 0) return;
        // What is said of a later one may come first, and none may be missing between.
        if (!starts) for (let one = 1; one <= Math.min(nth, MOST - 1); one++) open(one);
        all[nth]?.line?.signal(message);
      },
      send: (bytes) => {
        const isTwice = bytes.length <= LITTLE && all[LEAST]?.isOpen === true;
        const size = all.filter(({ isOpen }) => isOpen).length > 1 ? PIECE : bytes.length;
        let at = 0;
        do {
          const part = bytes.subarray(at, at + size);
          at += size;
          const piece = new Uint8Array(HEAD + part.length);
          new DataView(piece.buffer).setUint32(0, sent++);
          piece[4] = at >= bytes.length ? 1 : 0;
          piece.set(part, HEAD);
          if (!isTwice) best().send(piece);
          // Always on the same: with a few on each a lost one is not missed there for half a second.
          else for (const { line } of [all[0]!, all[LEAST]!]) line!.send(piece);
        } while (at < bytes.length);
      },
      widen,
      by: () => all[0]?.line?.by?.() ?? "straight",
      close: (end) => {
        isClosed = true;
        for (const { line } of all) line?.close(end);
      },
    };
  };

function joined(parts: Uint8Array[]): Uint8Array {
  const all = new Uint8Array(parts.reduce((sum, { length }) => sum + length, 0));
  let at = 0;
  for (const part of parts) {
    all.set(part, at);
    at += part.length;
  }
  return all;
}
