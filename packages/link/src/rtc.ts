import { z } from "zod";

import { type Connection, type Wire } from "./connection";
import { relayed } from "./relayed";
import { type Dial, Ways } from "./ways";

/** Tells a device how its address looks from outside. In one network the two find each other without it. */
export const STUN = "stun:stun.cloudflare.com:3478";
/** The longest message of a line has a picture's frame of 64 KiB in it, and what waited to go along. */
export const LEAST_MESSAGE = 128 * 1024;

const signal = z.union([
  z.object({ type: z.enum(["offer", "answer"]), sdp: z.string().max(64 * 1024) }),
  z.object({ candidate: z.string().max(1024), mid: z.string().max(64) }),
]);
/** What the two ends of a WebRTC line tell each other. */
export type Signal = z.infer<typeof signal>;
/** Undefined: a newer version says something that this one does not know. */
export const readSignal = (message: unknown): Signal | undefined => signal.safeParse(message).data;

/**
 * All that is between a socket of the relay and a connection. The connection takes `wire`, and what comes on the socket
 * goes to `hear`. `to`: the connection, once there is one. `heard`: something came over a line, if only that the other end
 * has had what was said.
 */
export function farWire(
  socket: Wire,
  dial: Dial | undefined,
  to: () => Pick<Connection, "hear" | "ended"> | undefined,
  heard?: () => void,
): { wire: Wire; hear: (data: string | Uint8Array) => void } & Pick<Ways, "hurry" | "route"> {
  const ways = new Ways(
    socket,
    {
      hear: (data) => {
        let until: Promise<void> | undefined;
        for (const heard of line.hear(data)) until = to()?.hear(heard);
        return until;
      },
      moved: () => line.moved(),
      dead: () => to()?.ended(),
      ...(heard && { heard }),
    },
    dial,
  );
  const line = relayed(ways.wire);
  return {
    wire: { ...line.wire, direct: ways.direct },
    hear: (data) => ways.hear(data),
    hurry: () => ways.hurry(),
    route: (by) => ways.route(by),
  };
}
