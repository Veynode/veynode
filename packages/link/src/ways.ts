import type { Route } from "@veynode/protocol";

import type { Wire } from "./connection";

type Data = string | Uint8Array;

/** What a line says while it lasts. `signal`: something for the other end's, over the connection there is. */
export type LineEvents = {
  signal: (message: unknown) => void;
  open: () => void;
  hear: (bytes: Uint8Array) => void;
  /** Also when it could not open. */
  closed: () => void;
  /** No line would be better now, and it costs little to look again after so long. `hasFailed`: one was tried. */
  none: (retryMs: number, hasFailed?: boolean) => void;
  /** It works, and the next one will be better. */
  again: () => void;
};
/** One try to reach the other device straight. What it is given comes once and in order, for as long as it is open. */
export type Line = {
  signal: (message: unknown) => void;
  send: (bytes: Uint8Array) => void;
  /** How many bytes it has not sent yet. */
  waits?: () => number;
  /**
   * It is slow, and may take more of the network. True: that has just begun, and it is too early to say how it is.
   * `then`: once all of it is there, if it had not begun before.
   */
  widen?: (then?: () => void) => boolean;
  close: (end: End) => void;
  /** Where it leads along. Without it, straight to the other device through whatever is between. */
  by?: () => Route["by"];
};
/** How a line ended. `broken`: it did not open or last. `poor`: worse than the relay. `slow`: that is to be seen. */
export type End = "done" | "broken" | "poor" | "slow";
/** `starts`: it makes the first word, and the other one answers. */
export type Dial = (on: LineEvents, starts: boolean) => Line;

/** So many messages in so long are worth a line: each has a cost at a relay. */
const BUSY = 24;
const BUSY_MS = 3000;
/** With fewer it is given up, as it wakes the radio of a phone every few seconds. The pulses of a connection are 4 to 8. */
const FEW = 20;
const FEW_MS = 30_000;
const OPEN_MS = 15_000;
/** Why a line is given up. */
const Why = { broken: 0, enough: 1, poor: 2, slow: 3 } as const;
type Reason = (typeof Why)[keyof typeof Why];
/**
 * When it tries again: twice as long after each time, up to the second. One that broke may be back in a moment. Networks
 * that let none through seldom change, and one that was worse than the relay mostly stays so.
 */
const RETRIES_MS = { broken: [2000, 30_000], closed: [15_000, 600_000], poor: [30_000, 1_800_000] } as const;
/** One that lasted so long was good: what went before does not count any more. */
const GOOD_MS = 60_000;
/** While something is said, the other end is asked so often how long that takes. No word for so long: the line is gone. */
const ASK_MS = 700;
const ANSWER_MS = 800;
/** When a timer comes so late, this end was busy or asleep, and has not heard yet what may have come meanwhile. */
const LATE_MS = 400;
/** Neither the line nor the relay has said a word for so long, or for so many round trips of the relay: both are gone. */
const DEAD_MS = 5000;
const DEAD_TRIPS = 4;
/**
 * A line is worse than the relay when an answer waits so much longer than it has to, and than one of the relay, for so
 * many in a row. If it waits a lot longer, that counts twice.
 */
const WAITS_MS = 150;
const WAITS_LONG_MS = 600;
const POOR = 3;
/** Or when it leads a longer way than the relay does, as with a VPN. */
const LONGER = 1.5;
const LONGER_MS = 30;
/** With more than this on it an answer waits behind what is said, which tells nothing of the way. */
const LITTLE = 64 * 1024;
/**
 * It is then slow when it carries less than so much of what the relay does, as WebRTC gets much slower when packets are
 * lost. Below so many bytes in a ms that is tried out: all goes over the relay for so long.
 */
const SLOWER = 0.6;
const SLOW = 1500;
const TRY_MS = 5000;
/**
 * An answer that takes longer comes from another network, where packets are lost now and then. With much to say the line
 * takes more of it at once there, or pictures of a screen would come seconds late until it seems slow.
 */
const FAR_MS = 25;
/** With so much waiting on such a line it does not wait for the next answer to see that. */
const MUCH = 32 * 1024;
/** So long all goes on over the relay while such a line gets ready, or the first of it would come late. */
const READY_MS = 5000;
/** But not until the other end gives it up, which has counted `OPEN_MS` since before this one heard of the line. */
const SPARE_MS = 2000;
/** So long it is remembered what the relay carries. */
const KNOWN_MS = 600_000;
/** The other end hears at the latest after so much what has come, also when nothing is said to it. */
const TELL = 256 * 1024;
/** Whoever wants to see how long the relay takes gets that so often. */
const MEASURE_MS = 5000;
/** The relay's socket would be closed while nothing goes over it. */
const HERE_MS = 45_000;

/** `[u8 kind][u32 how many messages of the other end came and were taken]`, then the message. */
const HEAD = 5;
const Kind = { bytes: 0, text: 1, ping: 2, pong: 3, had: 4 } as const;
/** What the two ends say over the relay of their lines. Neither a handshake nor a receipt looks like it. */
const SAID = /^way (begin|lost|here|ask|told|hurry) (\d{1,9}) (\d{1,9})(?: ([0-3]))?$/;

const encoder = new TextEncoder();
const decoder = new TextDecoder();

type Way = {
  id: number;
  madeAt: number;
  line?: Line;
  /** Since when all that this end sends goes over it. */
  since?: number;
  /** Whether the other end said that it sends over it, and what came before that word did. */
  isTheirs: boolean;
  isOpen: boolean;
  /** The end that begins first has asked how far it leads, or lets it get ready for much. Until this it does not begin. */
  readies?: ReturnType<typeof setTimeout> | undefined;
  isWidening?: boolean;
  /** For the end that starts: there was much to say already when it began. The other end may be too old to look after that. */
  isBusy: boolean;
  early: Data[];
  came: number;
  /** How many of them whoever is above has dealt with: until then they are in its way, and no more should come. */
  taken: number;
  /** What the other end has not confirmed, and how many before that it has. */
  unsure: Data[];
  unsureBytes: number;
  sure: number;
  /** What was taken since this end last sent something, in bytes. */
  untold: number;
  isLost: boolean;
  /** Why, and how long it lasted. The other end may know better why, as one that is closed there only seems to break here. */
  why: Reason;
  lasted: number;
  /** Of what this end sent, what the other one had when it lost the line. */
  had?: number;
  /** When it was last heard, and asked without an answer so far. */
  heard: number;
  asked?: number | undefined;
  asks?: ReturnType<typeof setTimeout> | undefined;
  doubts?: ReturnType<typeof setTimeout>;
  /** Since it was asked: the bytes that waited then, and those that came or were confirmed. */
  before: number;
  moved: number;
  /** The shortest time that an answer took while there was little on it, how many such there were, and poor ones. */
  trip: number;
  took?: number;
  answers: number;
  poor: number;
  slow: number;
  /** When the relay was asked for an answer and has not given it, when it last did, and how long that and the shortest took. */
  relayAsked?: number | undefined;
  relayTold: number;
  relayTook: number;
  relayTrip: number;
  /** The next one is to open at once. */
  isNext: boolean;
  /** When to try again, if the line said so. */
  retryMs?: number;
  hasFailed?: boolean;
  late?: ReturnType<typeof setTimeout>;
  beat?: ReturnType<typeof setInterval>;
};

/** How much goes over a way, both to and fro. */
class Meter {
  #bytes = 0;
  #since = performance.now();
  /** Of the last seconds, in bytes a ms. */
  #last: number[] = [];
  /** The most in one second. */
  best = 0;

  add(bytes: number): void {
    this.#bytes += bytes;
    const now = performance.now();
    if (now - this.#since < 1000) return;
    const rate = this.#bytes / (now - this.#since);
    this.#last = [...this.#last.slice(-2), rate];
    this.best = Math.max(this.best, rate);
    this.#bytes = 0;
    this.#since = now;
  }

  get rate(): number {
    // In the first second it is that much at least.
    if (this.#last.length === 0) return this.#bytes / 1000;
    return this.#last.reduce((sum, one) => sum + one, 0) / this.#last.length;
  }
}

/**
 * Two ways to one device: a socket that is there from the start, over the relay or a local network, and while there is
 * much to say a line that is better, as it leads there straight or by a cable. Below, the first one is called the relay.
 * Whoever sends sees one wire: nothing is lost, doubled or overtaken when it changes.
 *
 * Each end says `begin` over the relay, and sends all after that over the line. So the other one knows what comes first.
 * The one that starts waits for that of the other one.
 * When either loses the line, finds it worse than a relay or has no more use for it, both say over the relay how much
 * had come, and what had not is sent again there. A relay that lies about any of this only gives the connection frames
 * that do not open, which ends it.
 */
export class Ways {
  /** For what is above: like a socket. `direct` is for the `Wire` of a connection. */
  readonly wire: Wire;
  readonly direct: Wire["direct"];
  #way: Way | undefined;
  /** The number of the last try. */
  #last = 0;
  /** What is sent between the loss of a line and the word of what had come over it. */
  #held: Data[] = [];
  #signal: ((message: unknown) => void) | undefined;
  #starts = false;
  #count = 0;
  #countsSince = 0;
  readonly #retries = { broken: 0, closed: 0, poor: 0 };
  #retryAt = 0;
  #isClosed = false;
  #relayHeard = 0;
  /** What goes over the line, or over the relay since the last one. */
  #meter = new Meter();
  /** What a line carried that seemed slow, while the relay shows whether it does better. */
  #slow: { rate: number; since: number } | undefined;
  /** How much the last line carried, and what the relay did after one that was slow. */
  #rate = 0;
  #relayRate: { rate: number; at: number } | undefined;
  /** For `route`: when the relay was asked without a line, how long it took, and how the last line ended. */
  #measured = -Infinity;
  #relayTook: number | undefined;
  #ended: { was: NonNullable<Route["last"]>["was"]; at: number } | undefined;

  constructor(
    private readonly socket: Wire,
    /**
     * `hear`: until when it has dealt with that, if not at once. `room`: `ahead` may be less. `heard`: anything came over a line. `dead`: no way is left.
     * Only the end that starts says so, as it can come again. For the other one a phone may only be asleep.
     */
    private readonly on: {
      hear: (data: Data) => void | Promise<void>;
      moved: () => void;
      room?: () => void;
      heard?: () => void;
      dead?: () => void;
    },
    private readonly dial: Dial | undefined,
  ) {
    this.wire = { send: (data) => this.#send(data), close: () => this.#close() };
    this.direct = dial && {
      begin: (signal, starts) => {
        this.#signal = signal;
        this.#starts = starts;
      },
      hear: (message) => this.#signalled(message),
    };
  }

  /** While all goes over a line: how much of it the other end has not confirmed, in bytes. */
  get ahead(): number | undefined {
    return this.#way?.since === undefined ? undefined : this.#way.unsureBytes;
  }

  /** How it leads there now. `by`: how without a line. It also asks how long that takes, for the next time. */
  route(by: Route["by"]): Route {
    const way = this.#way;
    const now = performance.now();
    const last = this.#ended && { was: this.#ended.was, ago: now - this.#ended.at };
    if (way?.since !== undefined && !way.isLost && !way.asks) this.#ask(way, true);
    if (way?.since !== undefined && !way.isLost) return { by: way.line?.by?.() ?? "straight", ms: way.took, last };
    if (this.#signal && !this.#isClosed && now - this.#measured > MEASURE_MS) {
      this.#measured = now;
      this.socket.send("way ask 0 0");
    }
    return { by, ms: this.#relayTook, last };
  }

  /**
   * The networks are others than when it last tried, or it may do now what it might not. A line that is there may not be
   * the best one any more. The end that starts is told, as only that one tries.
   */
  hurry(): void {
    if (this.#isClosed) return;
    const way = this.#way;
    // Also one that only opens: it may be the last thing that is wanted now.
    if (way) this.#next(way);
    if (this.#ended?.was === "none") this.#ended = undefined;
    Object.assign(this.#retries, { broken: 0, closed: 0, poor: 0 });
    this.#retryAt = 0;
    if (this.#signal && !this.#starts) this.socket.send("way hurry 0 0");
  }

  #next(way: Way): void {
    if (way.isLost) return;
    way.isNext = true;
    this.#lose(way, Why.enough);
  }

  /** Something came over the relay. */
  hear(data: Data): void {
    this.#relayHeard = performance.now();
    const said = this.#signal && typeof data === "string" ? SAID.exec(data) : null;
    if (!said) {
      this.#counts();
      if (!this.#way?.since) this.#carries(data.length);
      return void this.on.hear(data);
    }
    const [, what, id, count, why] = said;
    if (what === "here") return;
    if (what === "hurry") return void (this.#starts && this.hurry());
    // Also without a line, or when this end has no more of it.
    if (what === "ask") return this.socket.send(`way told ${id} 0`);
    if (what === "told" && id === "0") return void (this.#relayTook = performance.now() - this.#measured);
    const way = this.#way;
    if (way?.id !== Number(id)) {
      // Its first word is still on its way here, and it was given up meanwhile.
      if (what === "lost" && !this.#starts && Number(id) > this.#last) this.#refuse(Number(id));
      return;
    }
    if (what === "told") {
      if (way.relayAsked === undefined) return;
      way.relayTold = performance.now();
      way.relayTook = this.#relayTook = way.relayTold - way.relayAsked;
      way.relayTrip = Math.min(way.relayTrip, way.relayTook);
      way.relayAsked = undefined;
      return;
    }
    if (what === "begin") {
      // The other end has been told by now that none of that came, and sends it again.
      if (way.isLost) return;
      way.isTheirs = true;
      for (const one of way.early.splice(0)) this.#take(way, one);
      if (way.isOpen) this.#begin(way);
      return;
    }
    way.had = Number(count);
    const theirs = Number(why ?? Why.broken) as Reason;
    this.#lose(way, theirs);
    way.why = Math.max(way.why, theirs) as Reason;
    this.#settle(way);
  }

  #counts(): void {
    const now = performance.now();
    if (!this.#way && now - this.#countsSince > BUSY_MS) {
      this.#countsSince = now;
      this.#count = 0;
    }
    this.#count++;
    if (this.#isClosed || !this.#starts || this.#way) return;
    if (this.#count >= BUSY && now >= this.#retryAt) this.#open(++this.#last);
  }

  #open(id: number): Way | undefined {
    const way: Way = {
      ...{
        id,
        madeAt: performance.now(),
        isTheirs: false,
        isOpen: false,
        isBusy: false,
        early: [],
        came: 0,
        taken: 0,
        unsure: [],
        unsureBytes: 0,
        sure: 0,
        untold: 0,
      },
      ...{
        isLost: false,
        why: Why.broken,
        lasted: 0,
        isNext: false,
        heard: 0,
        before: 0,
        moved: 0,
        trip: Infinity,
        answers: 0,
        poor: 0,
        slow: 0,
      },
      ...{ relayTold: 0, relayTook: 0, relayTrip: Infinity },
    };
    this.#way = way;
    this.#last = id;
    if (this.#starts) way.late = setTimeout(() => this.#lose(way), OPEN_MS);
    try {
      way.line = this.dial!(
        {
          signal: (message) => way.isLost || this.#signal?.({ way: id, message }),
          open: () => this.#opened(way),
          hear: (bytes) => this.#hearLine(way, bytes),
          closed: () => this.#lose(way),
          none: (retryMs, hasFailed = false) => {
            way.retryMs ??= retryMs;
            way.hasFailed = hasFailed;
            this.#lose(way, Why.enough);
          },
          again: () => this.#next(way),
        },
        this.#starts,
      );
      // It may have closed at once.
      if (way.isLost) way.line.close("done");
    } catch {
      this.#lose(way);
    }
    return this.#way;
  }

  #signalled(said: unknown): void {
    const { way: id, message } = said as { way?: unknown; message?: unknown };
    if (typeof id !== "number" || this.#isClosed) return;
    const isNew = !this.#starts && !this.#way && id > this.#last;
    const way = isNew ? this.#open(id) : this.#way;
    if (way?.id === id && !way.isLost) way.line?.signal(message);
  }

  /** With much to say it is first seen how far the line leads: to another network it takes several channels from the start. */
  #opened(way: Way): void {
    if (way.readies || way.isOpen || way.isLost || this.#isClosed) return;
    // The end that starts begins after the other one, so that one is enough.
    if (this.#starts || !way.line?.widen || this.#meter.rate * ASK_MS < LITTLE) return this.#begin(way);
    // The answer may be lost and take a second more, so it is far as soon as that is late.
    way.readies = setTimeout(() => {
      way.isWidening = true;
      const left = way.madeAt + OPEN_MS - SPARE_MS - performance.now();
      way.readies = setTimeout(() => this.#begin(way), Math.max(0, Math.min(READY_MS, left)));
      if (!way.line!.widen!(() => this.#begin(way))) this.#begin(way);
    }, FAR_MS);
    this.#sendLine(way, Kind.ping);
  }

  #begin(way: Way): void {
    if (this.#isClosed || way.isLost || way.since !== undefined) return;
    clearTimeout(way.readies);
    way.isOpen = true;
    // Whoever is on the line may be somebody else in this network, who cannot say `begin` over the relay.
    if (this.#starts && !way.isTheirs) return;
    clearTimeout(way.late);
    this.socket.send(`way begin ${way.id} 0`);
    way.since = way.heard = performance.now();
    // The other end may have seen enough a little sooner.
    this.#tried();
    way.isBusy = this.#starts && this.#meter.rate * ASK_MS >= LITTLE;
    this.#meter = new Meter();
    this.#askRelay(way);
    if (way.isBusy) this.#ask(way, true);
    // It may have closed just now.
    if (way.isLost) return;
    this.#count = 0;
    way.beat = setInterval(
      () => {
        if (!this.#starts) return this.socket.send(`way here ${way.id} 0`);
        if (this.#count < FEW) this.#lose(way, Why.enough);
        this.#count = 0;
      },
      this.#starts ? FEW_MS : HERE_MS,
    );
    this.on.moved();
  }

  #send(data: Data): void {
    if (this.#isClosed) return;
    this.#counts();
    const way = this.#way;
    this.#carries(data.length);
    if (way?.since === undefined) return this.socket.send(data);
    if (way.isLost) {
      way.unsureBytes += data.length;
      return void this.#held.push(data);
    }
    way.unsure.push(data);
    way.unsureBytes += data.length;
    this.#sendLine(way, typeof data === "string" ? Kind.text : Kind.bytes, data);
    if (way.unsureBytes >= MUCH && way.trip > FAR_MS && way.trip < Infinity) this.#widens(way);
    if (!way.asks && !way.isLost) way.asks = setTimeout(() => this.#ask(way), ASK_MS);
  }

  #sendLine(way: Way, kind: number, data: Data = ""): void {
    const payload = typeof data === "string" ? encoder.encode(data) : data;
    const all = new Uint8Array(HEAD + payload.length);
    all[0] = kind;
    new DataView(all.buffer).setUint32(1, way.taken);
    all.set(payload, HEAD);
    way.untold = 0;
    try {
      way.line!.send(all);
    } catch {
      this.#lose(way);
    }
  }

  /** A line may be gone without a word, as when a phone leaves the Wi-Fi. It goes on for as long as something is unsure. */
  #ask(way: Way, isWanted = false): void {
    way.asks = undefined;
    if (way.unsure.length === 0 && !isWanted) return;
    way.asked = performance.now();
    way.before = way.unsureBytes;
    way.moved = 0;
    this.#sendLine(way, Kind.ping);
    if (way.isLost) return;
    this.#looksIn(way, ANSWER_MS);
    const [trip = WAITS_MS] = [way.trip, way.relayTrip].filter(Number.isFinite);
    const ms = Math.min(trip + WAITS_MS, ANSWER_MS / 2);
    way.doubts = setTimeout(() => {
      const isSilent = performance.now() - way.heard >= ms;
      if (way.asked !== undefined && (isSilent || way.moved < LITTLE)) this.#askRelay(way);
    }, ms);
  }

  /** Whether an answer is as late on the relay, where this end, the other one or the whole network may be busy. */
  #askRelay(way: Way): void {
    if (way.isLost || way.relayAsked !== undefined) return;
    way.relayAsked = performance.now();
    this.socket.send(`way ask ${way.id} 0`);
  }

  /** `isAgain`: the timers of a tab out of sight are always late, so it waits for that only once. */
  #looksIn(way: Way, ms: number, isAgain = false): void {
    const at = performance.now() + ms;
    way.asks = setTimeout(() => {
      if (!isAgain && performance.now() - at > LATE_MS) this.#looksIn(way, LATE_MS, true);
      else this.#look(way);
    }, ms);
  }

  /** There was no answer in time. While anything else comes, what is said here only has to wait. */
  #look(way: Way): void {
    const now = performance.now();
    if (now - way.heard < ANSWER_MS) {
      this.#judge(way, now - way.asked!);
      if (!way.isLost) this.#looksIn(way, ANSWER_MS);
      return;
    }
    if (way.relayTold > way.asked!) return this.#lose(way);
    this.#askRelay(way);
    if (now - Math.max(way.relayAsked!, this.#relayHeard, way.heard) > this.#deadMs(way))
      return this.#starts ? this.on.dead?.() : this.#lose(way);
    this.#looksIn(way, WAITS_MS);
  }

  #deadMs = ({ relayTrip }: Way): number => Math.max(DEAD_MS, Number.isFinite(relayTrip) ? DEAD_TRIPS * relayTrip : 0);

  #answered(way: Way): void {
    if (way.asked === undefined) return;
    const took = performance.now() - way.asked;
    clearTimeout(way.doubts);
    const isMuch = way.isBusy || way.moved + way.before >= LITTLE;
    way.isBusy = false;
    if (!(isMuch && took > FAR_MS && this.#widens(way))) this.#judge(way, took, true);
    way.asked = undefined;
    if (way.isLost) return;
    clearTimeout(way.asks);
    way.asks = setTimeout(() => this.#ask(way), Math.max(0, ASK_MS - took));
  }

  /** `took`: how long it has waited for an answer, which `isThere` now or not. */
  #judge(way: Way, took: number, isThere = false): void {
    // Without any answer yet nobody knows how long it has to take.
    const waits = took - (way.trip === Infinity ? 0 : way.trip);
    if (way.moved + way.before >= LITTLE) {
      const known = this.#relayRate && performance.now() - this.#relayRate.at < KNOWN_MS ? this.#relayRate : undefined;
      const least = known ? known.rate * SLOWER : SLOW;
      way.slow = waits > WAITS_MS && way.moved / took < least ? way.slow + 1 : 0;
      if (way.slow > 0 && this.#widens(way)) return;
      if (way.slow >= POOR) this.#lose(way, Why.slow);
      return;
    }
    if (isThere) {
      way.took = took;
      way.trip = Math.min(way.trip, took);
      const isLonger = way.trip > way.relayTrip * LONGER && way.trip - way.relayTrip > LONGER_MS;
      if (++way.answers >= POOR && isLonger) return this.#lose(way, Why.poor);
    }
    // While the relay has not answered either, nobody knows whose fault it is.
    const more = way.relayTold > way.asked! ? took - way.relayTook : 0;
    if (waits <= WAITS_MS || more <= WAITS_MS) way.poor = 0;
    else way.poor += waits > WAITS_LONG_MS ? 2 : 1;
    if (way.poor > 0 && this.#widens(way)) return;
    if (way.poor >= POOR) this.#lose(way, Why.poor);
  }

  /** Whether it may get better by itself soon. */
  #widens(way: Way): boolean {
    if (!way.line?.widen?.()) return false;
    way.slow = way.poor = 0;
    return true;
  }

  /** With little to say the relay seems slow too. Then the line stays for a while, which does no harm with that. */
  #tried(): void {
    const { best } = this.#meter;
    if (this.#slow && best > 0) this.#relayRate = { rate: best, at: performance.now() };
    this.#slow = undefined;
  }

  /** Once a line was slow: is the relay any faster? */
  #carries(bytes: number): void {
    this.#meter.add(bytes);
    const now = performance.now();
    if (!this.#slow || this.#way || now - this.#slow.since < TRY_MS) return;
    const { rate } = this.#slow;
    const { best } = this.#meter;
    this.#tried();
    if (rate < best * SLOWER) return;
    this.#retries.poor = Math.max(0, this.#retries.poor - 1);
    this.#retryAt = now;
  }

  #hearLine(way: Way, bytes: Uint8Array): void {
    if (way.isLost || bytes.length < HEAD) return;
    way.heard = performance.now();
    this.on.heard?.();
    const more = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(1) - way.sure;
    if (more < 0 || more > way.unsure.length) return this.#lose(way);
    way.sure += more;
    let bytesMore = 0;
    for (const data of way.unsure.splice(0, more)) bytesMore += data.length;
    way.unsureBytes -= bytesMore;
    way.moved += bytesMore + bytes.length - HEAD;
    if (more > 0) this.on.room?.();
    const payload = bytes.subarray(HEAD);
    const [kind] = bytes;
    if (kind === Kind.ping) return this.#sendLine(way, Kind.pong);
    // Before it began: it is so near that it needs no more.
    if (kind === Kind.pong)
      return way.since !== undefined ? this.#answered(way) : way.isWidening ? undefined : this.#begin(way);
    if (kind !== Kind.bytes && kind !== Kind.text) return;
    const data = kind === Kind.text ? decoder.decode(payload) : payload;
    this.#carries(payload.length);
    if (way.isTheirs) this.#take(way, data);
    else way.early.push(data);
  }

  #take(way: Way, data: Data): void {
    // It may be lost by the answer to the one before. The other end knows how many came, and sends the rest again.
    if (way.isLost) return;
    way.came++;
    this.#counts();
    const taken = () => {
      way.taken++;
      way.untold += data.length;
      if (way.untold >= TELL && !way.isLost && !this.#isClosed) this.#sendLine(way, Kind.had);
    };
    const until = this.on.hear(data);
    if (until) void until.then(taken);
    else taken();
  }

  #lose(way: Way, why: Reason = Why.broken): void {
    if (way.isLost || this.#isClosed) return;
    way.isLost = true;
    way.why = why;
    way.lasted = way.since === undefined ? 0 : performance.now() - way.since;
    this.#stop(way);
    this.#rate = this.#meter.rate;
    if (way.since !== undefined) this.#meter = new Meter();
    this.socket.send(`way lost ${way.id} ${way.came} ${why}`);
    this.on.room?.();
    this.#settle(way);
    if (this.#way === way && way.since !== undefined && this.#starts) this.#awaits(way);
  }

  /** The word of the other end has to come now, or all that is said here would wait for it without end. */
  #awaits(way: Way, isAgain = false): void {
    const ms = isAgain ? LATE_MS : this.#deadMs(way);
    const at = performance.now();
    way.late = setTimeout(() => {
      const now = performance.now();
      if (this.#relayHeard > at) this.#awaits(way);
      else if (!isAgain && now - at - ms > LATE_MS) this.#awaits(way, true);
      else this.on.dead?.();
    }, ms);
  }

  /** Says when to try again. */
  #waits({ since, lasted, why, retryMs = 0 }: Way): void {
    const now = performance.now();
    if (since !== undefined) this.#retries.closed = 0;
    if (lasted > GOOD_MS) Object.assign(this.#retries, { broken: 0, poor: 0 });
    if (why === Why.enough) return void (this.#retryAt = now + retryMs);
    const kind = why >= Why.poor ? "poor" : since === undefined ? "closed" : "broken";
    const [first, last] = RETRIES_MS[kind];
    this.#retryAt = now + Math.min(first * 2 ** this.#retries[kind]++, last);
  }

  #remembers({ since, why, isNext, hasFailed }: Way): void {
    // Where no line would be better there was none to speak of.
    if (isNext || (since === undefined && why === Why.enough && !hasFailed)) return;
    const was = since === undefined ? "none" : why >= Why.poor ? "poor" : why === Why.enough ? "quiet" : "broken";
    this.#ended = { was, at: performance.now() };
  }

  #refuse(id: number): void {
    this.#last = id;
    this.socket.send(`way lost ${id} 0 0`);
  }

  /** Once both ends have said what came. */
  #settle(way: Way): void {
    if (!way.isLost || way.had === undefined || this.#way !== way) return;
    clearTimeout(way.late);
    this.#way = undefined;
    this.#waits(way);
    this.#remembers(way);
    if (way.why === Why.slow) this.#slow = { rate: this.#rate, since: performance.now() };
    // Only now, or the other end would hear that it is closed before it hears why.
    way.line?.close(
      way.why === Why.slow
        ? "slow"
        : way.why === Why.poor
          ? "poor"
          : way.why === Why.broken && way.lasted < GOOD_MS
            ? "broken"
            : "done",
    );
    this.#count = way.isNext ? BUSY : 0;
    const again = way.unsure.slice(Math.max(0, way.had - way.sure));
    for (const data of [...again, ...this.#held.splice(0)]) this.socket.send(data);
    if (way.since !== undefined) this.on.moved();
    this.on.room?.();
  }

  #stop(way: Way): void {
    clearTimeout(way.asks);
    clearTimeout(way.doubts);
    clearTimeout(way.late);
    clearTimeout(way.readies);
    clearInterval(way.beat);
  }

  #close(): void {
    if (this.#isClosed) return;
    this.#isClosed = true;
    if (this.#way) this.#stop(this.#way);
    this.#way?.line?.close("done");
    this.on.room?.();
    this.socket.close();
  }
}
