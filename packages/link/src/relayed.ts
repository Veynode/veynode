import { sign, toBase64Url } from "@veynode/crypto";
import { RELAY, RELAY_PROTOCOL, type RelayAsk, relayWords } from "@veynode/protocol";

import type { SignedIn } from "./account-client";
import type { Wire } from "./connection";

/** So much may be on its way: what the line takes in one round trip, and in so long besides. */
const AHEAD_MS = 200;
const FIRST = 64 * 1024;
const LEAST = 16 * 1024;
const MOST = 2 * 1024 * 1024;
/** So often it lets the line run empty for once, to see how long a round trip takes without a queue. */
const LOOK_MS = 10_000;
/** The same when round trips take longer than its own queue explains: a phone may have left the Wi-Fi. */
const LOOK_SOON_MS = 2000;
/** On a slow line a long frame would hold up what is typed, and look like silence. A picture of a screen stays whole. */
const LONG = 64 * 1024;
const PART = 16 * 1024;
/** The other end hears what has come after so much, or so long after the first of it. */
const TELL = 256 * 1024;
const TELL_MS = 50;
/** So little may wait longer to be told of, as it may soon go along with something else: a relay counts its messages. */
const LITTLE = LEAST / 2;
const TELL_LITTLE_MS = 500;
/** What may wait goes along with the next that may not, or after so long. */
const HOLD_MS = 16;
const MOST_HELD = 16 * 1024;
/** From here on what comes as bytes are bundles. As a receipt it is one of nothing. */
const BUNDLES = "00";
/** `[u32 bytes had][u16 how many ms ago the last of them came][u8 whether to answer soon]`, then `[u32 length][frame]` each. */
const BUNDLE_HEAD = 7;

/** With what to open a socket for this. It is good for this one thing. `at`: where the gateway is, if not as it says. */
export async function relaySocket(
  { gateway, account, identity, directory }: Pick<SignedIn, "gateway" | "account" | "identity" | "directory">,
  ask: Pick<RelayAsk, "to" | "answer"> = {},
  at = gateway,
): Promise<[url: string, protocols: string[]]> {
  const time = Date.now();
  const whole = { account, from: identity.publicKey, ...ask };
  const words = (text: string) => new TextEncoder().encode(text);
  const proof = await sign(identity.privateKey, words(relayWords(whole, time)));
  const query = new URLSearchParams({ ...whole, at: String(time), proof }).toString();
  const url = at.replace(/^http/, "ws") + RELAY;
  return directory.relayProtocol ? [url, [RELAY_PROTOCOL, toBase64Url(words(query))]] : [`${url}?${query}`, []];
}

/**
 * The wire over a relay, which passes on what it gets and keeps what the other end does not take: with no end to it, it
 * would run out of memory. So each end says how many bytes it has had, as a text of digits, and no more than a window is
 * on its way. A connection says its first words as text and all else as bytes, so the two do not meet.
 *
 * An end that knows bundles begins its digits with a 0, which one from before reads as the same number. Who sees that
 * says `BUNDLES` once, and sends bundles from then on: short frames together, and how much it has had along with them.
 *
 * What is on its way cannot be overtaken any more, and what waits for room here can. So the window is no larger than the
 * line needs to be busy.
 */
export function relayed(socket: Wire): {
  wire: Wire;
  hear: (data: string | Uint8Array) => (string | Uint8Array)[];
  /** The socket leads there another way now. */
  moved: () => void;
} {
  let window = FIRST;
  let sent = 0;
  /** How much of that the other end has. */
  let taken = 0;
  /** Of each frame on its way when it was sent, and what was sent and taken then. */
  const underway: { at: number; sent: number; taken: number; isAlone: boolean }[] = [];
  /** How long a frame and the word of it take when nothing is before them, and when one last went like that. */
  let trip = Infinity;
  let alone = performance.now();
  let looksAfter = LOOK_MS;
  /** What waits for room goes on with this. */
  let waits: (() => void) | undefined;

  let came = 0;
  let cameAt = 0;
  let late: ReturnType<typeof setTimeout> | undefined;
  let lateAt = Infinity;
  /** Whether the other end knows bundles, and whether each of the two sends them by now. */
  let knows = false;
  let bundles = false;
  let getsBundles = false;
  let held: Uint8Array[] = [];
  let heldBytes = 0;
  let holds: ReturnType<typeof setTimeout> | undefined;

  const told = () => {
    clearTimeout(late);
    late = undefined;
    lateAt = Infinity;
    came = 0;
  };
  const tell = () => {
    if (knows) return sendBundle();
    socket.send(`0${came}`);
    told();
  };
  const tellIn = (ms: number) => {
    const at = performance.now() + ms;
    if (at >= lateAt) return;
    clearTimeout(late);
    lateAt = at;
    late = setTimeout(tell, ms);
  };
  const had = (bytes: number, isUrgent: boolean) => {
    came += bytes;
    cameAt = performance.now();
    if (came >= TELL) tell();
    else tellIn(isUrgent || came > LITTLE ? TELL_MS : TELL_LITTLE_MS);
  };

  const goOn = () => {
    waits?.();
    waits = undefined;
  };
  // The last frame may go beyond it, or a small window would never show that the line could take more.
  const hasRoom = (inMs = 0) => sent - taken < (performance.now() + inMs - alone > looksAfter ? 1 : window);
  const goes = (bytes: number) => {
    const at = performance.now();
    const isAlone = sent === taken;
    if (isAlone) alone = at;
    sent += bytes;
    underway.push({ at, sent, taken, isAlone });
  };
  /** With all that was held, and what is to be told. */
  const sendBundle = () => {
    clearTimeout(holds);
    holds = undefined;
    if (!bundles) socket.send(BUNDLES);
    bundles = true;
    if (held.length > 0) goes(heldBytes);
    const all = new Uint8Array(BUNDLE_HEAD + 4 * held.length + heldBytes);
    const view = new DataView(all.buffer);
    view.setUint32(0, came);
    view.setUint16(4, came > 0 ? Math.min(performance.now() - cameAt, 0xffff) : 0);
    // It would wait for the word of this, or would before one that takes its time is there.
    view.setUint8(6, hasRoom(TELL_LITTLE_MS) ? 0 : 1);
    let at = BUNDLE_HEAD;
    for (const frame of held) {
      view.setUint32(at, frame.length);
      all.set(frame, at + 4);
      at += 4 + frame.length;
    }
    held = [];
    heldBytes = 0;
    told();
    socket.send(all);
  };
  /** `ago`: how long the other end has kept this to itself. */
  const heard = (bytes: number, ago = 0) => {
    taken += bytes;
    const now = performance.now() - ago;
    let last;
    while (underway[0] && underway[0].sent <= taken) {
      last = underway.shift()!;
      if (last.isAlone) trip = Math.max(1, now - last.at);
    }
    if (last) {
      const ms = Math.max(1, now - last.at);
      const took = taken - last.taken;
      trip = Math.min(trip, ms);
      looksAfter = ms > trip + 1.2 * AHEAD_MS ? LOOK_SOON_MS : LOOK_MS;
      // Only when the line had enough to do it shows how fast it is.
      if (waits) {
        const fits = (took / ms) * (trip + AHEAD_MS);
        // As long as nothing queues up on the way it could take more.
        const isFree = ms < trip + AHEAD_MS / 2;
        window = Math.min(MOST, Math.max(LEAST, isFree ? Math.max(window, 2 * took) : fits));
      }
    }
    if (hasRoom()) goOn();
  };
  return {
    wire: {
      part: (bytes) => (bytes > LONG ? PART : LONG),
      room: () => {
        if (hasRoom()) return undefined;
        return new Promise((resolve) => (waits = resolve));
      },
      send: (data, mayWait = false) => {
        if (typeof data === "string") return socket.send(data);
        if (!knows) {
          goes(data.length);
          return socket.send(data);
        }
        held.push(data);
        heldBytes += data.length;
        if (!mayWait || heldBytes > MOST_HELD) sendBundle();
        else holds ??= setTimeout(sendBundle, HOLD_MS);
      },
      close: () => {
        clearTimeout(late);
        clearTimeout(holds);
        goOn();
        socket.close();
      },
    },
    moved: () => {
      trip = Infinity;
      looksAfter = LOOK_SOON_MS;
    },
    /** What of it is for the connection. */
    hear: (data) => {
      if (typeof data === "string") {
        if (!/^\d{1,9}$/.test(data)) return [data];
        if (data === BUNDLES) getsBundles = true;
        knows ||= /^0\d/.test(data);
        // It cannot have had more than there was.
        heard(Math.min(Number(data), sent - taken));
        return [];
      }
      if (!getsBundles) {
        had(data.length, true);
        return [data];
      }
      const bundle = readBundle(data);
      // The connection refuses it then.
      if (!bundle) return [data];
      const { frames, bytes, ago, isUrgent } = bundle;
      if (bytes > 0) heard(Math.min(bytes, sent - taken), ago);
      if (frames.length > 0)
        had(
          frames.reduce((sum, frame) => sum + frame.length, 0),
          isUrgent,
        );
      return frames;
    },
  };
}

/** Undefined: it is none. */
function readBundle(data: Uint8Array) {
  if (data.length < BUNDLE_HEAD) return undefined;
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const frames: Uint8Array[] = [];
  let at = BUNDLE_HEAD;
  while (at < data.length) {
    if (at + 4 > data.length) return undefined;
    const end = at + 4 + view.getUint32(at);
    if (end > data.length) return undefined;
    frames.push(data.subarray(at + 4, end));
    at = end;
  }
  return { frames, bytes: view.getUint32(0), ago: view.getUint16(4), isUrgent: view.getUint8(6) === 1 };
}
