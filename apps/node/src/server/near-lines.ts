import { ADDRESS, type Dial, type Line, type LineEvents, Ranking } from "@veynode/link";
import { randomBytes } from "node:crypto";
import { networkInterfaces } from "node:os";
import { z } from "zod";

/** Where a line comes in, beside `/peer`. */
export const LINE = "/line";
/** So long an address has to answer, and so often it is asked: the first time may take longer for no fault of its own. */
const ANSWER_MS = 900;
const ASKS = 4;
/**
 * What each address is given to hand over, once: as much as it can in so long. Two ways can answer as fast and yet carry
 * twenty times as much, such as the two networks that a Mac makes of one Thunderbolt cable. It also shows an address that
 * lets nothing longer through. The first of it does not count, as every way is slow then.
 */
const LOAD = 16 * 1024 * 1024;
const LOAD_MS = 200;
const FIRST = 512 * 1024;
/** Less is not worth another line: a cable is faster by more, and one more address in the same Wi-Fi is not. */
const LEAST_MS = 0.3;
/** So long an address is left out that answers but takes no line. */
const OTHER_MS = 60_000;
/** When no address is better, how long until the next look: a cable may be there by then. */
const AGAIN_MS = 15_000;
/** How often all are measured again while a line is in use. */
const ROUND_MS = 10_000;

/** So long WebRTC may take to open, and when it is tried again if it does not or was poor: later each time. */
const RTC_MS = 10_000;
/** One that lasted so long was good. */
const GOOD_MS = 60_000;
const RTC_AGAIN_MS = [30_000, 1_800_000] as const;

const ask = z.object({ near: z.literal("ask") });
const answer = z.object({
  near: z.string().min(1).max(100),
  addresses: z.array(z.string().regex(ADDRESS)).max(16),
});
/** A number that a computer gave itself where nobody gives any: at the end of a cable, such as Thunderbolt. */
export const isByCable = (address: string): boolean => address.startsWith("169.254.");
const asksForNear = (message: unknown): boolean => ask.safeParse(message).success;

type Socket = { send: (bytes: Uint8Array<ArrayBuffer>) => unknown; close: () => void };
type Taken = { open: (socket: Socket) => void; hear: (bytes: Uint8Array) => void; closed: () => void };

/** How long a word to this address and back takes. Infinity: nobody is there. */
async function tripTo(address: string): Promise<number> {
  const at = address.lastIndexOf(":");
  let least = Infinity;
  const until = performance.now() + ANSWER_MS;
  for (let nth = 0; nth < ASKS; nth++) {
    const began = performance.now();
    const { promise, resolve } = Promise.withResolvers<boolean>();
    const late = setTimeout(resolve, until - began, false);
    // Whoever is there answers that it is, before anything is said.
    const socket = Bun.connect({
      hostname: address.slice(0, at),
      port: Number(address.slice(at + 1)),
      socket: { open: () => resolve(true), data: () => {}, connectError: () => resolve(false) },
    });
    socket.then(
      (one) => void promise.then(() => one.end()),
      () => resolve(false),
    );
    const isThere = await promise;
    clearTimeout(late);
    if (!isThere) return least;
    least = Math.min(least, performance.now() - began);
  }
  return least;
}

/** How long `FIRST` takes once it is at full speed. Infinity: it does not get there, or another computer has this address. */
async function loadFrom(address: string, word: string): Promise<number> {
  const at = address.lastIndexOf(":");
  const { promise, resolve } = Promise.withResolvers<number>();
  const late = setTimeout(resolve, ANSWER_MS, Infinity);
  let bytes = 0;
  let began: { at: number; bytes: number } | undefined;
  const ends = () => {
    const more = bytes - began!.bytes;
    resolve(more > 0 ? ((performance.now() - began!.at) * FIRST) / more : Infinity);
  };
  let enough: Timer | undefined;
  // Not with `fetch`: that would go through a proxy, follow whoever else has the address, and take all they send.
  const socket = Bun.connect({
    hostname: address.slice(0, at),
    port: Number(address.slice(at + 1)),
    socket: {
      open: (to) => void to.write(`GET ${pathOf(word)} HTTP/1.1\r\nHost: veynode\r\nConnection: close\r\n\r\n`),
      data: (_, some) => {
        if (bytes === 0 && !some.toString("latin1", 0, 12).endsWith(" 200")) resolve(Infinity);
        bytes += some.length;
        if (!began && bytes > FIRST) {
          began = { at: performance.now(), bytes };
          clearTimeout(late);
          enough = setTimeout(ends, LOAD_MS);
        }
        if (bytes > LOAD) ends();
      },
      close: () => (began ? ends() : resolve(Infinity)),
      connectError: () => resolve(Infinity),
    },
  });
  socket.then(
    (one) => void promise.then(() => one.terminate()),
    () => resolve(Infinity),
  );
  const ms = await promise;
  clearTimeout(late);
  clearTimeout(enough);
  return ms;
}

const pathOf = (word: string) => `${LINE}?word=${encodeURIComponent(word)}`;
/** The networks that this computer is in. */
function numbersOf(): Set<string> {
  const here = Object.values(networkInterfaces()).flatMap((one) => one ?? []);
  return new Set(here.filter(({ internal }) => !internal).map(({ address }) => address));
}

/**
 * Lines between two computers that reach each other in a local network or by a cable, such as Thunderbolt. The one that
 * comes says over the connection that it wants one, and gets a word that is good for one socket, and where to go with it.
 */
export class NearLines {
  /** Those that no socket has come with yet, and all whose line is not closed. */
  readonly #expected = new Map<string, Taken>();
  readonly #words = new Set<string>();

  /** `addresses`: where this computer is reached now. */
  constructor(private readonly addresses: () => string[]) {}

  /** For one connection. `base`: the address of the way that is there already, if that is near too. */
  dialTo(base: string | undefined): Dial {
    const ranking = new Ranking(LEAST_MS);
    let networks = "";
    /** What `loadFrom` said. While a line is in use its own load would be in the way. */
    const loads = new Map<string, number>();
    const measure = async (word: string, addresses: string[]) => {
      // Two computers can have the same number, each in a network of its own virtual machines, and would find themselves.
      const own = numbersOf();
      if (networks !== (networks = [...own].join())) {
        ranking.forgive();
        loads.clear();
      }
      const others = addresses.filter((address) => !own.has(address.slice(0, address.lastIndexOf(":"))));
      const all = [...new Set([...(base === undefined ? [] : [base]), ...others])];
      const paths = await Promise.all(all.map(async (address) => ({ address, ms: await tripTo(address) })));
      // One after the other, as two may share a cable or an antenna.
      for (const path of paths) {
        if (path.ms === Infinity) continue;
        const load = loads.get(path.address) ?? (await loadFrom(path.address, word));
        if (load < Infinity) loads.set(path.address, load);
        path.ms += load;
      }
      ranking.measured(paths);
    };
    return (on) => {
      const { line, isClosed, closes, open, hear, closed } = lineOf(on);
      let used: string | undefined;
      let round: Timer | undefined;
      let isUsed = false;
      // Each round asks again, as the other computer may have got another address, such as at a cable.
      const ask = () => on.signal({ near: "ask" });
      const go = async (word: string, addresses: string[]) => {
        await measure(word, addresses);
        if (isClosed()) return;
        if (used !== undefined) {
          if (ranking.challenger(used) !== undefined) on.again();
          else round = setTimeout(ask, ROUND_MS);
          return;
        }
        used = ranking.better(base);
        if (used === undefined) return on.none(AGAIN_MS);
        const address = used;
        let isOpen = false;
        const socket = new WebSocket(`ws://${used}${pathOf(word)}`);
        socket.binaryType = "arraybuffer";
        socket.onopen = () => {
          isOpen = true;
          open(socket);
          if (!isClosed()) round = setTimeout(ask, ROUND_MS);
        };
        socket.onmessage = ({ data }: MessageEvent<ArrayBuffer>) => hear(new Uint8Array(data));
        socket.onclose = () => {
          if (!isOpen) ranking.poor(address, OTHER_MS);
          closed();
        };
        closes(socket);
      };
      ask();
      return {
        ...line,
        by: () => (isByCable(used ?? "") ? "cable" : "network"),
        send: (bytes) => {
          isUsed = true;
          line.send(bytes);
        },
        signal: (message) => {
          const said = answer.safeParse(message).data;
          if (said) go(said.near, said.addresses).catch(closed);
        },
        close: (end) => {
          clearTimeout(round);
          if (end === "poor" && used !== undefined) ranking.poor(used);
          // Perhaps it lets less through now, or nothing, though it still answers.
          if ((end === "broken" || end === "slow") && used !== undefined) loads.delete(used);
          // The other end has never said that it is there: somebody else has taken the socket.
          if (end === "broken" && !isUsed && used !== undefined) ranking.poor(used, OTHER_MS);
          line.close(end);
        },
      };
    };
  }

  /** The other end of `dialTo`. */
  readonly answer: Dial = (on) => {
    const word = randomBytes(24).toString("base64url");
    const { line, open, hear, closed } = lineOf(on);
    this.#expected.set(word, { open, hear, closed });
    this.#words.add(word);
    return {
      ...line,
      signal: (message) => {
        if (asksForNear(message)) on.signal({ near: word, addresses: this.addresses() });
      },
      close: (end) => {
        this.#expected.delete(word);
        this.#words.delete(word);
        line.close(end);
      },
    };
  };

  /** What to answer to who wants to know how fast this way is. Undefined: nobody that is known. */
  load(word: string | null): Response | undefined {
    return this.#words.has(word ?? "") ? new Response(new Uint8Array(LOAD)) : undefined;
  }

  /** A socket has come with this word. Undefined: nobody waits for it. */
  take(word: string | null): Taken | undefined {
    const taken = this.#expected.get(word ?? "");
    this.#expected.delete(word ?? "");
    return taken;
  }
}

/** A line over a socket that is there only later. */
function lineOf(on: LineEvents) {
  let socket: Pick<Socket, "close"> | undefined;
  let open: Socket | undefined;
  let isClosed = false;
  const unlessClosed = (then: () => void) => () => void (isClosed || then());
  const line: Omit<Line, "signal"> = {
    send: (bytes) => {
      if (!open) throw new Error("The line is closed");
      open.send(bytes as Uint8Array<ArrayBuffer>);
    },
    close: () => {
      isClosed = true;
      open = undefined;
      socket?.close();
    },
  };
  return {
    line,
    isClosed: () => isClosed,
    closes: (its: Pick<Socket, "close">) => void (socket = its),
    open: (its: Socket) => {
      socket = its;
      if (isClosed) return its.close();
      open = its;
      on.open();
    },
    hear: (bytes: Uint8Array) => void (isClosed || on.hear(bytes)),
    closed: unlessClosed(on.closed),
  };
}

/** Near if there is a way that is better, and else by WebRTC, which has times of its own when it is tried again. */
export function nearElse(near: Dial, rtc: Dial | undefined): Dial {
  if (!rtc) return near;
  let retries = 0;
  let retryAt = 0;
  let networks = "";
  return (on, starts) => {
    let late: Timer | undefined;
    let isRtc = false;
    let openAt = Infinity;
    const later = () => {
      const [first, last] = RTC_AGAIN_MS;
      retryAt = performance.now() + Math.min(first * 2 ** retries++, last);
    };
    const none = (retryMs: number) => {
      if (networks !== (networks = [...numbersOf()].join())) retries = retryAt = 0;
      if (performance.now() < retryAt) return on.none(retryMs);
      line.close("done");
      isRtc = true;
      let isOpen = false;
      const fails = () => {
        clearTimeout(late);
        if (isOpen) return on.closed();
        later();
        on.none(retryMs, true);
      };
      const open = () => {
        clearTimeout(late);
        openAt = performance.now();
        isOpen = true;
        on.open();
      };
      late = setTimeout(fails, RTC_MS);
      try {
        line = rtc({ ...on, open, closed: fails }, starts);
      } catch {
        fails();
      }
    };
    let line = near({ ...on, none }, starts);
    return {
      signal: (message) => line.signal(message),
      send: (bytes) => line.send(bytes),
      by: () => line.by?.() ?? "straight",
      widen: (then) => line.widen?.(then) ?? false,
      close: (end) => {
        clearTimeout(late);
        if (performance.now() - openAt > GOOD_MS) retries = 0;
        if (isRtc && end === "poor") later();
        line.close(end);
      },
    };
  };
}

/** The other end of a line of either kind: which one, what is said tells. `rtc`: how a browser gets here. */
export const either =
  (near: Dial, rtc: Dial | undefined): Dial =>
  (on) => {
    let line: Line | undefined;
    let isRtc = false;
    return {
      signal: (message) => {
        if (asksForNear(message) && !isRtc) line ??= near(on, false);
        else if (!isRtc) {
          if (!rtc) return on.closed();
          // Nothing near was better for the other end.
          line?.close("done");
          isRtc = true;
          line = rtc(on, false);
        }
        line?.signal(message);
      },
      send: (bytes) => line!.send(bytes),
      widen: (then) => line?.widen?.(then) ?? false,
      close: (end) => line?.close(end),
    };
  };
