import { afterEach, beforeEach, expect, jest, test } from "bun:test";

import type { Dial, Line, LineEvents } from "./ways";
import { wide } from "./wide";

beforeEach(() => void jest.useFakeTimers());
afterEach(() => void jest.useRealTimers());

/** Two ends of a line, each of whose parts keeps an order of its own. */
function connect() {
  const parts = { page: [] as LineEvents[], node: [] as LineEvents[] };
  const sent = { count: 0 };
  /** How long each takes. */
  const ms = [5, 90, 40, 1, 20, 60];
  const dialOf =
    (me: "page" | "node", other: "page" | "node"): Dial =>
    (on) => {
      const nth = parts[me].push(on) - 1;
      return {
        signal: () => {},
        send: (bytes) => {
          sent.count++;
          setTimeout(() => parts[other][nth]!.hear(bytes), ms[nth]);
        },
        waits: () => 0,
        close: () => {},
      };
    };
  const heard = { page: [] as Uint8Array[], node: [] as Uint8Array[] };
  const closed: string[] = [];
  const end = (me: "page" | "node", other: "page" | "node", to: () => Line): Line =>
    wide(dialOf(me, other), dialOf(me, other))(
      {
        signal: (message) => queueMicrotask(() => to().signal(message)),
        open: () => {},
        hear: (bytes) => heard[me].push(bytes.slice()),
        closed: () => closed.push(me),
        none: () => {},
        again: () => {},
      },
      me === "page",
    );
  const page: Line = end("page", "node", () => node);
  const node: Line = end("node", "page", () => page);
  return { page, node, parts, heard, sent, closed };
}

test("a line made of several keeps the order and the messages, whichever end finds it slow", async () => {
  for (const slow of ["page", "node"] as const) {
    const ends = connect();
    const { page, node, parts, heard, sent, closed } = ends;
    for (const on of [parts.page[0]!, parts.node[0]!]) on.open();
    const said = Array.from({ length: 60 }, (_, at) => new Uint8Array(at * 397).fill(at));
    for (const one of said.slice(0, 20)) node.send(one);
    expect(sent.count).toBe(20);
    let isWide = false;
    expect(ends[slow].widen!(() => (isWide = true))).toBe(true);
    await Promise.resolve();
    // The other end only gets its own once something is said of them.
    for (const nth of [1, 2, 3, 4, 5]) parts.page[nth]!.signal("offer");
    await Promise.resolve();
    expect([parts.page.length, parts.node.length]).toEqual([6, 6]);
    // One that does not open is not missed.
    parts.node[3]!.closed();
    expect(isWide).toBe(false);
    for (const nth of [1, 2, 4, 5]) for (const on of [parts.page[nth]!, parts.node[nth]!]) on.open();
    // The other end has not heard yet that one of its own is not wanted.
    expect(isWide).toBe(slow === "node");
    for (const one of said.slice(20)) node.send(one);
    page.send(said[50]!);
    jest.advanceTimersByTime(200);
    expect(heard.node).toEqual([said[50]!]);
    expect(heard.page).toEqual(said);
    expect(closed).toEqual([]);
    parts.node[2]!.closed();
    expect(closed).toEqual(["node"]);
    jest.advanceTimersByTime(5000);
    expect(ends[slow].widen!()).toBe(false);
  }
});

test("a part of which something is said before the one that comes first leaves no gap", async () => {
  const { node, parts, closed } = connect();
  parts.node[0]!.open();
  node.signal({ nth: 3, message: "offer" });
  expect(parts.node.length).toBe(4);
  node.signal({ nth: 99, message: "offer" });
  expect(parts.node.length).toBe(6);
  node.send(new Uint8Array(10));
  node.close("done");
  expect(closed).toEqual([]);
});
