import type { Dial, Line, LineEvents } from "@veynode/link";
import { afterEach, beforeEach, expect, jest, test } from "bun:test";

import { either, LINE, nearElse, NearLines } from "./near-lines";

const ends: (() => unknown)[] = [];
beforeEach(() => void jest.useFakeTimers());
afterEach(async () => {
  jest.useRealTimers();
  for (const end of ends.splice(0)) await end();
});

/** Lines that do nothing by themselves. */
function lines() {
  const all: { on: LineEvents; heard: unknown[]; ends: string[] }[] = [];
  const dial: Dial = (on) => {
    const one = { on, heard: [] as unknown[], ends: [] as string[] };
    all.push(one);
    const line: Line = { signal: (what) => one.heard.push(what), send: () => {}, close: (end) => one.ends.push(end) };
    return line;
  };
  return { all, dial };
}

test("without a better address nearby it goes on by WebRTC, which has a wait of its own when that fails", () => {
  const [near, rtc] = [lines(), lines()];
  const said: string[] = [];
  const on: LineEvents = {
    signal: () => {},
    hear: () => {},
    open: () => said.push("open"),
    closed: () => said.push("closed"),
    none: (ms, hasFailed) => said.push(`none ${ms}${hasFailed ? " failed" : ""}`),
    again: () => {},
  };
  const dial = nearElse(near.dial, rtc.dial);
  dial(on, true);
  near.all[0]!.on.none(15_000);
  expect([near.all[0]!.ends, rtc.all.length, said]).toEqual([["done"], 1, []]);
  // Nothing comes through.
  jest.advanceTimersByTime(10_000);
  expect(said.splice(0)).toEqual(["none 15000 failed"]);
  // Nearby it looks again before that.
  jest.advanceTimersByTime(15_000);
  dial(on, true);
  near.all[1]!.on.none(15_000);
  expect([rtc.all.length, said.splice(0)]).toEqual([1, ["none 15000"]]);
  jest.advanceTimersByTime(15_000);
  dial(on, true);
  near.all[2]!.on.none(15_000);
  rtc.all[1]!.on.open();
  jest.advanceTimersByTime(60_000);
  rtc.all[1]!.on.closed();
  expect(said.splice(0)).toEqual(["open", "closed"]);
  // Whether the relay is faster than this one is only tried out, so it does not have to wait after that.
  dial(on, true).close("slow");
  dial(on, true);
  near.all.at(-1)!.on.none(15_000);
  expect([rtc.all.length, said]).toEqual([3, []]);
});

test("the other end goes along from one kind to the other, and back only with the next line", () => {
  const [near, rtc] = [lines(), lines()];
  const line = either(near.dial, rtc.dial)({} as LineEvents, false);
  const offer = { type: "offer", sdp: "" };
  for (const said of [{ near: "ask" }, offer, { near: "ask" }]) line.signal(said);
  expect(near.all.map(({ heard, ends }) => [heard, ends])).toEqual([[[{ near: "ask" }], ["done"]]]);
  expect(rtc.all).toHaveLength(1);
  expect(rtc.all[0]!.heard[0]).toEqual(offer);
});

test("whoever widens a line hears when it is wide, whichever kind it is of", () => {
  let told = 0;
  const wide: Dial = () => ({ signal: () => {}, send: () => {}, widen: (then) => (then?.(), true), close: () => {} });
  const line = either(wide, wide)({} as LineEvents, false);
  line.signal({ type: "offer", sdp: "" });
  line.widen!(() => told++);
  nearElse(wide, wide)({} as LineEvents, true).widen!(() => told++);
  expect(told).toBe(2);
});

test("of ways that answer as fast the one that carries more is taken, and none that carries nothing", async () => {
  jest.useRealTimers();
  const { promise: used, resolve } = Promise.withResolvers<string>();
  const serve = (name: string, load: () => Promise<Response>) => {
    const server = Bun.serve({
      hostname: "127.0.0.1",
      port: 0,
      fetch: (request) => {
        expect(new URL(request.url).pathname).toBe(LINE);
        if (!request.headers.has("upgrade")) return load();
        resolve(name);
        return new Response();
      },
    });
    ends.push(() => server.stop(true));
    return `127.0.0.1:${server.port}`;
  };
  const part = new Uint8Array(1024 * 1024);
  /** The first of it takes longer than the rest, or the rest longer than the first. */
  const load = (first: number, rest: number) => async () =>
    new Response(
      new ReadableStream({
        start: async (to) => {
          await Bun.sleep(first);
          to.enqueue(part);
          await Bun.sleep(rest);
          for (let nth = 0; nth < 2; nth++) to.enqueue(part);
          to.close();
        },
      }),
    );
  const addresses = [
    serve("other computer", async () => new Response("Not found", { status: 404 })),
    serve("slow", load(0, 100)),
    serve("fast", load(60, 0)),
  ];
  const line = new NearLines(() => []).dialTo(undefined)({ signal: () => {}, closed: () => {} } as never, true);
  line.signal({ near: "word", addresses });
  expect(await used).toBe("fast");
  line.close("done");
});
