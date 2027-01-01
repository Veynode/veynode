import type { Earlier, LaterPart, LogPart, Params, SessionEvent } from "@veynode/protocol";

import type { Log } from "./log";
import { changedIn, earlierOf, joined, outline } from "./outline";
import { type From, withoutPictures } from "./pictures";

/**
 * So many entries are a part of a log, or some more. A page puts all it has together again for every few words that
 * come, so this is also how much a phone has to do then. They are some ten screens of it.
 */
const PART = 600;
/**
 * But all that is done between two texts is one row. So one of the places where a part may begin counts for no more than
 * so many entries, or the part may be shorter than the screen that it has to fill. A part of so many times its size
 * will do anyway.
 */
const PLACE = 30;
const TIMES = 5;
/** With fewer places than this it may still not fill the screen, and is up to twice as long. */
const FEW = 16;

/** What a page that has the log up to `after` gets: no more than it needs. */
export function logAfter(log: Log, { after, at, from, windowed }: Omit<Params<"session/open">, "sessionId">): LogPart {
  // The log of a computer that was put back to a day before is another one: shorter, or with other entries since then.
  const isOther = after > log.seq || (at !== undefined && !log.hasTime(at));
  const known = isOther ? 0 : after;
  const start = partStart(log, { from });
  const earlier = earlierThan(log, start);
  if (windowed && after === 0 && from !== undefined) {
    const gap = gapAfter(log, start, from);
    if (gap) {
      const first = joined(outline([...log.entries(start, gap.from)], 0));
      const last = joined(outline([...log.entries(gap.until)], 0));
      return {
        events: [...first, ...last],
        earlier,
        gap: { from: earlierThan(log, gap.from)!, until: earlierThan(log, gap.until)! },
      };
    }
  }
  // It goes on where the page is.
  if (!earlier || earlier.seq <= known + 1) return { events: joined(newsAfter(log, known)) };
  return { events: joined(outline([...log.entries(start)], 0)), earlier };
}

/**
 * An old search hit and the live end. Skip only whole turns between independent page boundaries. As in partStart,
 * count entries that will be sent together once. A move can change earlier rows, and the last App may still be shown.
 */
function gapAfter(log: Log, start: number, target: number): { from: number; until: number } | undefined {
  if (log.length - start <= 2 * PART) return;
  let first = start;
  for (let sent = 0; first < log.length && sent < PART; first++) if (!log.is(first, "more")) sent++;
  let about = log.pending;
  let until: number | undefined;
  let from: number | undefined;
  let count = 0;
  for (let i = log.length - 1; i >= first && log.seqOf(i) > target; i--) {
    about = Math.min(about, log.reachOf(i));
    if (!log.is(i, "more")) count++;
    if (log.is(i, "moved") || log.is(i, "branch") || log.is(i, "app")) {
      if (from !== undefined) break; // Already in the part around the hit.
      until = undefined;
    }
    if (count < PART || about < i || !log.is(i, "start") || !log.is(i, "prompt")) continue;
    if (!log.is(i - 1, "turn_end") && !log.is(i - 1, "error")) continue;
    if (until === undefined) {
      until = i;
      count = 0;
    } else from = i;
  }
  return from !== undefined && until !== undefined && from < until ? { from, until } : undefined;
}

/** What `outline` has of all after `after`. Of what is before that only what it goes by is read. */
function newsAfter(log: Log, after: number): SessionEvent[] {
  const start = log.indexOf(after + 1);
  const news = [...log.entries(start)];
  const about = earlierOf(log, news, after + 1);
  const first = about.reduce((least, { seq }) => Math.min(least, seq), after + 1);
  // They may have ended with the turn.
  const ends = log.only(["turn_end", "error"], log.indexOf(first), start);
  return outline([...[...about, ...ends].sort((a, b) => a.seq - b.seq), ...news], after);
}

/**
 * The part of the log that ends before the entry `before`. What was answered later in it goes with it: a page that has
 * not all of what comes after the part does not know that.
 */
export function logBefore(log: Log, before: number): LogPart {
  const end = log.indexOf(before);
  const start = partStart(log, { end });
  const part = [...log.entries(start, end)];
  if (log.reachFrom(end) < end) {
    const asked = new Set<string>();
    for (const event of part) {
      if ("requestId" in event) asked.add(event.requestId);
      else if (event.type === "app") asked.add(event.app.id);
    }
    for (let i = end; asked.size > 0 && i < log.length; i++) {
      if (log.reachOf(i) >= end || !(log.is(i, "answer") || log.is(i, "app_result"))) continue;
      const event = log.at(i);
      if (
        (event.type === "answer" && asked.has(event.requestId)) ||
        (event.type === "app_result" && asked.has(event.appId))
      )
        part.push(event);
    }
  }
  return { events: joined(outline(part, 0)), earlier: earlierThan(log, start) };
}

/**
 * The part of the log that begins with the entry `from`, up to where another one may begin. How the plan in it is by now
 * goes with it: the later parts may only change it, and the page has it here.
 */
export function logFrom(log: Log, from: number): LaterPart {
  const start = log.indexOf(from);
  let end = start + 1;
  for (let count = 1; end < log.length; end++) {
    if (count >= PART && log.is(end, "start")) break;
    if (!log.is(end, "more")) count++;
  }
  // Only look for a later boundary when a call or answer crosses the first possible one.
  let about = log.awaited;
  if (about < end || log.reachFrom(end) < end) {
    const first = end;
    end = log.length;
    for (let i = log.length - 1; i > first; i--) {
      about = Math.min(about, log.reachOf(i));
      if (about >= i && log.is(i, "start")) end = i;
    }
  }
  const part = [...log.entries(start, end)];
  const plan = log.last(["plan", "prompt"], end);
  if (plan !== undefined && plan >= start && log.is(plan, "plan")) {
    let next = end;
    let last: number | undefined;
    for (; next < log.length && !log.is(next, "prompt"); next++) if (log.is(next, "plan")) last = next;
    if (last !== undefined) part.push(log.at(last));
  }
  return { events: joined(outline(part, 0)), later: earlierThan(log, end) };
}

/**
 * Of all before that entry only what is about one thing, as a page gets it: see `session/pick`. Pictures are left out one
 * after the other, as there is no room for all of a long chat.
 */
export function pick(from: From, { before, what }: Omit<Params<"session/pick">, "sessionId">): SessionEvent[] {
  const { events: log } = from;
  const end = log.indexOf(before);
  if (what === "pictures") {
    const { others, calls } = log.picturesBefore(end);
    const pictures: SessionEvent[] = [];
    for (const event of others) pictures.push(...withoutPictures([event], from));
    for (const id of calls) {
      for (const event of withoutPictures(outline(log.about(id), 0), from)) pictures.push(event);
    }
    return pictures.sort((a, b) => a.seq - b.seq);
  }
  // Without the agent's calls, which say no more about them.
  if (what === "apps") return [...log.only(["app", "app_result"], 0, end)];
  const edits: SessionEvent[][] = [];
  // One call after the other, as there is no room for all that they wrote.
  for (const call of log.changes(end))
    if (changedIn(call).length > 0) edits.push(withoutPictures(outline(call, 0), from));
  return edits.flat().sort((a, b) => a.seq - b.seq);
}

/** Where the part that ends before `end` begins, with `from` and all after it. 0: with the log. */
export function partStart(
  log: Log,
  { end = log.length, from = Infinity, size = PART }: { end?: number; from?: number | undefined; size?: number },
): number {
  /** The first entry that one of those from here on is about. */
  let about = Math.min(log.awaited, log.reachFrom(end));
  let count = 0;
  let places = 0;
  for (let i = Math.min(end, log.length) - 1; i > 0; i--) {
    about = Math.min(about, log.reachOf(i));
    const isStart = log.is(i, "start");
    if (!log.is(i, "more")) count++;
    if (isStart) places++;
    if (count < size || (places < size / PLACE && count < (places < FEW ? 2 : 1) * TIMES * size)) continue;
    if (about >= i && isStart && log.seqOf(i) <= from) return i;
  }
  return 0;
}

/** What a page has to know of what is before the entry there. */
function earlierThan(log: Log, start: number): Earlier | undefined {
  if (start === 0 || start >= log.length) return undefined;
  const apps = new Map(log.appsBefore(start).map(({ title, server }) => [title, server]));
  const turn = log.last(["prompt", "turn_end", "error"], start);
  const prompt = log.last(["prompt"], start);
  return {
    seq: log.seqOf(start),
    at: log.timeOf(start),
    running: turn !== undefined && log.is(turn, "prompt"),
    promptAt: prompt === undefined ? undefined : log.timeOf(prompt),
    ...(apps.size > 0 && { apps: [...apps] }),
  };
}
