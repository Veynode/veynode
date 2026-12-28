import { type Connection, type Dial, type farWire, Ways, type Wire } from "@veynode/link";

/** What stands in the socket cannot be overtaken any more, and what waits for room can. */
const MOST_AHEAD = 256 * 1024;
/** The same on a line that is faster than the first way, such as a cable. */
const MOST_ON_LINE = 2 * 1024 * 1024;
const PART = 64 * 1024;
/** So short that a fast network does not run dry. */
const LOOK_MS = 2;

/** The wire of a socket that leads to the other computer straight. `ahead`: how much of what it was given it still has. */
export function nearWire(
  socket: Wire,
  ahead: () => number,
  most = () => MOST_AHEAD,
): Wire & { /** There may be room now. */ look: () => void } {
  let isClosed = false;
  let waits: (() => void) | undefined;
  const hasRoom = () => isClosed || ahead() < most();
  const look = () => {
    if (hasRoom()) waits?.();
  };
  return {
    look,
    send: (data) => socket.send(data),
    part: () => PART,
    room: () => {
      if (hasRoom()) return undefined;
      return new Promise((resolve) => {
        // No socket of a client says when it has room again.
        const looks = setInterval(look, LOOK_MS);
        waits = () => {
          clearInterval(looks);
          waits = undefined;
          resolve();
        };
      });
    },
    close: () => {
      isClosed = true;
      socket.close();
    },
  };
}

/** The same with a line beside it, while there is much to say and one that is faster: as `farWire` has it. */
export function nearWays(
  socket: Wire,
  ahead: () => number,
  dial: Dial,
  to: () => Pick<Connection, "hear" | "ended"> | undefined,
): ReturnType<typeof farWire> {
  const on = {
    hear: (data: string | Uint8Array) => to()?.hear(data),
    moved: () => {},
    // On a fast line this is far sooner than the next look.
    room: () => wire.look(),
    dead: () => to()?.ended(),
  };
  const ways = new Ways(socket, on, dial);
  const most = () => (ways.ahead === undefined ? MOST_AHEAD : MOST_ON_LINE);
  const wire: ReturnType<typeof nearWire> = nearWire(ways.wire, () => ways.ahead ?? ahead(), most);
  return {
    wire: { ...wire, direct: ways.direct },
    hear: (data) => ways.hear(data),
    hurry: () => ways.hurry(),
    route: (by) => ways.route(by),
  };
}
