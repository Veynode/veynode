import type { Dial, Line, LineEvents } from "./ways";

/** So many together. More would take too much from others in the same network. */
const MOST = 4;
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
    const all: { line?: Line; isOpen: boolean }[] = [];
    let widened: number | undefined;
    let isClosed = false;
    let sent = 0;
    let turn = 0;
    /** Pieces that came before one that has to be first, by their number. */
    const early = new Map<number, Uint8Array>();
    let next = 0;
    let parts: Uint8Array[] = [];

    const hear = (piece: Uint8Array) => {
      early.set(new DataView(piece.buffer, piece.byteOffset, piece.byteLength).getUint32(0), piece);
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
        },
        // The first one goes on without another that could not open.
        closed: () => {
          if (first || one.isOpen) on.closed();
        },
      };
      try {
        one.line = (first ? dial : more)(events, starts);
        if (isClosed) one.line.close("done");
      } catch (error) {
        if (first) throw error;
      }
    };
    const widen = () => {
      if (isClosed) return false;
      const now = performance.now();
      if (widened !== undefined) return now - widened < WIDENS_MS;
      widened = now;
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
        const size = all.filter(({ isOpen }) => isOpen).length > 1 ? PIECE : bytes.length;
        let at = 0;
        do {
          const part = bytes.subarray(at, at + size);
          at += size;
          const piece = new Uint8Array(HEAD + part.length);
          new DataView(piece.buffer).setUint32(0, sent++);
          piece[4] = at >= bytes.length ? 1 : 0;
          piece.set(part, HEAD);
          best().send(piece);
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
