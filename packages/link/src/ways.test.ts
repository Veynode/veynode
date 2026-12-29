import { afterEach, beforeEach, expect, jest, spyOn, test } from "bun:test";

import { type Dial, type LineEvents, Ways } from "./ways";

beforeEach(() => void jest.useFakeTimers());
afterEach(() => void jest.useRealTimers());

type Data = string | Uint8Array;
const RELAY_MS = 60;
const LINE_MS = 5;

/** How long bytes take to leave, one after the other. */
function queue() {
  let free = 0;
  return (bytes: number, rate: number) => {
    const now = performance.now();
    free = Math.max(now, free) + bytes / rate;
    return free - now;
  };
}

/** Two ends with a relay between them, and lines that go when they are told. `isOff`: the node takes none. */
function connect(isOff = () => false) {
  const heard = { page: [] as Data[], node: [] as Data[] };
  const dead: number[] = [];
  /** When the page got anything over a line. */
  const heardAt: number[] = [];
  const relayed = { page: 0, node: 0, said: [] as string[] };
  /** The lines there were: `cut` says nothing to anybody. */
  const lines: { isCut: boolean; ms: number; widened: number[]; ends: { on: LineEvents; isOpen: boolean }[] }[] = [];
  /** What the network is like for the next line. */
  const net = {
    /** Nothing arrives before that. */
    stillUntil: 0,
    isShut: false,
    relayIsCut: false,
    rate: Infinity,
    relayRate: Infinity,
    relayMs: RELAY_MS,
    lineMs: LINE_MS,
    /** How long the other parts of a line take to open. */
    widensMs: 300,
    /** How long the first one takes. */
    opensMs: 0,
    signalMs: () => RELAY_MS,
  };
  const dial: Dial = (on, starts) => {
    if (!starts && isOff()) throw new Error("There are to be no lines");
    if (starts) lines.push({ isCut: net.isShut, ms: net.lineMs, widened: [], ends: [] });
    const line = lines.at(-1)!;
    const own = { on, isOpen: true };
    const leaves = queue();
    line.ends.push(own);
    const other = () => line.ends.find((one) => one !== own);
    const later = (then: () => void) => setTimeout(() => line.isCut || then(), line.ms);
    if (starts) queueMicrotask(() => on.signal("offer"));
    return {
      signal: (message) => {
        if (message === "offer") on.signal("answer");
        // One end always knows before the other.
        setTimeout(() => later(() => own.isOpen && on.open()), net.opensMs);
      },
      send: (bytes) => {
        if (!own.isOpen) throw new Error("closed");
        const ms = Math.max(line.ms + leaves(bytes.length, net.rate), net.stillUntil - performance.now());
        setTimeout(() => line.isCut || (other()?.isOpen && other()!.on.hear(bytes)), ms);
      },
      widen: (then) => {
        line.widened.push(performance.now());
        if (line.widened.length > 1 || !then) return false;
        setTimeout(then, net.widensMs);
        return true;
      },
      close: () => {
        own.isOpen = false;
        later(() => other()?.isOpen && other()!.on.closed());
      },
    };
  };
  const end = (me: "page" | "node", to: () => Ways) => {
    const leaves = queue();
    return new Ways(
      {
        send: (data) => {
          relayed[me]++;
          if (typeof data === "string") relayed.said.push(data);
          const ms = Math.max(net.relayMs + leaves(data.length, net.relayRate), net.stillUntil - performance.now());
          setTimeout(() => net.relayIsCut || to().hear(data), ms);
        },
        close: () => {},
      },
      {
        hear: (data) => void heard[me].push(data),
        moved: () => {},
        heard: () => void (me === "page" && heardAt.push(performance.now())),
        dead: () => dead.push(performance.now()),
      },
      dial,
    );
  };
  const page: Ways = end("page", () => node);
  const node: Ways = end("node", () => page);
  page.direct!.begin((message) => void setTimeout(() => node.direct!.hear(message), net.signalMs()), true);
  node.direct!.begin((message) => void setTimeout(() => page.direct!.hear(message), net.signalMs()), false);
  return { page, node, heard, relayed, lines, net, dead, heardAt };
}

const upTo = (count: number) => Array.from({ length: count }, (_, at) => String(at));
const pass = async (ms: number) => {
  for (let at = 0; at < ms; at++) {
    jest.advanceTimersByTime(1);
    await Promise.resolve();
  }
};

test("much goes over a line, and the relay hears hardly anything then", async () => {
  const { page, node, heard, relayed } = connect();
  let said = 0;
  const say = async (count: number) => {
    for (const until = said + count; said < until; said++) {
      page.wire.send(String(said));
      node.wire.send(String(said));
      await pass(10);
    }
  };
  await say(100);
  const before = relayed.page + relayed.node;
  await say(500);
  await pass(200);
  expect(relayed.page + relayed.node - before).toBe(0);
  expect(heard).toEqual({ page: upTo(600), node: upTo(600) });
});

test("a line to another network takes more of it at once when there is much to say, and only then", async () => {
  for (const [lineMs, bytes, isWidened] of [
    [30, 8000, true],
    [30, 100, false],
    [5, 8000, false],
  ] as const) {
    const { node, lines, net } = connect();
    net.lineMs = lineMs;
    let openedAt = 0;
    for (let at = 0; at < 180; at++) {
      node.wire.send(new Uint8Array(bytes));
      await pass(16);
      if (node.route("relay").by === "straight") openedAt ||= performance.now();
    }
    expect(openedAt).toBeGreaterThan(0);
    const [first = Infinity] = lines[0]!.widened;
    // Before it is used: until then the relay has all.
    if (isWidened) expect(first).toBeLessThan(openedAt);
    else expect(first).toBe(Infinity);
  }
});

test("a line that gets ready for much is waited for only so long, and may go before it is", async () => {
  for (const goes of [false, true]) {
    const { node, heard, lines, net } = connect();
    Object.assign(net, { lineMs: 30, widensMs: 1_000_000 });
    let openedAt: number | undefined;
    for (let at = 0; at < 400; at++) {
      node.wire.send(new Uint8Array(8000).fill(at / 2));
      await pass(16);
      if (goes && at === 200) for (const { on } of lines[0]!.ends) on.closed();
      if (node.route("relay").by === "straight") openedAt ??= performance.now();
    }
    expect(lines[0]!.widened.length > 0).toBe(true);
    expect(openedAt === undefined).toBe(goes);
    await pass(500);
    expect(heard.page.map((one) => one[0])).toEqual(Array.from({ length: 400 }, (_, at) => Math.floor(at / 2)));
  }
});

test("a line that opens late does not get ready for so long that the other end gives it up", async () => {
  const { node, lines, net } = connect();
  Object.assign(net, { lineMs: 30, opensMs: 12_000, widensMs: 1_000_000 });
  for (let at = 0; at < 1000; at++) {
    node.wire.send(new Uint8Array(8000));
    await pass(16);
  }
  expect(lines).toHaveLength(1);
  expect(node.route("relay").by).toBe("straight");
});

test("a line that leads a longer way than the relay is given up, and one that is a little slower is not", async () => {
  for (const [ms, isLeft] of [
    [200, true],
    [70, false],
  ] as const) {
    const { page, heard, lines, relayed } = connect();
    for (let at = 0; at < 400; at++) {
      page.wire.send(String(at));
      if (lines[0]) lines[0].ms = ms;
      await pass(10);
    }
    await pass(1000);
    expect(relayed.said.some((one) => /^way lost 1 \d+ 2$/.test(one))).toBe(isLeft);
    expect(heard.node).toEqual(upTo(400));
  }
});

/** The computer sends as much as goes through, with some always waiting, as `relayed` has it. */
async function download({ page, node, net }: ReturnType<typeof connect>, seconds: number): Promise<void> {
  const piece = new Uint8Array(16 * 1024);
  let due = 0;
  for (let ms = 0; ms < seconds * 1000; ms++) {
    if (node.ahead === undefined) for (due += net.relayRate; due > 0; due -= piece.length) node.wire.send(piece);
    else while (node.ahead! < net.rate * 250) node.wire.send(piece);
    if (ms % 50 === 0) page.wire.send("receipt");
    await pass(1);
  }
}

test("a line is not poor because it is full, however fast it is", async () => {
  for (const rate of [1000, 4000]) {
    const ends = connect();
    Object.assign(ends.net, { rate, relayRate: rate });
    await download(ends, 40);
    // Whether the relay is any faster than a slow one has to be tried out once.
    expect(ends.lines.length).toBeLessThanOrEqual(rate === 1000 ? 2 : 1);
    expect(ends.lines.at(-1)!.ends[0]!.isOpen).toBe(true);
  }
});

test("a slow line stays when the relay turns out no faster, or much slower", async () => {
  for (const relayRate of [1000, 300]) {
    const ends = connect();
    Object.assign(ends.net, { rate: 1000, relayRate });
    await download(ends, 60);
    expect(ends.lines.length).toBeLessThanOrEqual(3);
    expect(ends.lines.at(-1)!.ends[0]!.isOpen).toBe(true);
  }
});

test("a line that carries much less than the relay is left for longer, also when it closes before the reason comes", async () => {
  const ends = connect();
  Object.assign(ends.net, { rate: 300, relayRate: 4000 });
  await download(ends, 25);
  expect(ends.lines).toHaveLength(1);
  expect(ends.lines[0]!.ends.map(({ isOpen }) => isOpen)).toEqual([false, false]);
});

test("when all stands still for a moment nothing changes, and when both ways are gone that is said soon", async () => {
  const ends = connect();
  await talk(ends, 6);
  ends.net.stillUntil = performance.now() + 2000;
  await talk(ends, 6);
  expect(ends.lines).toHaveLength(1);
  const at = performance.now();
  ends.lines[0]!.isCut = ends.net.relayIsCut = true;
  await talk(ends, 9);
  expect(ends.dead[0]! - at).toBeWithin(4000, 8500);
});

test("the other end hears that something came once it was taken, and gets nothing twice when the line goes before", async () => {
  const sent: Data[] = [];
  const told: number[] = [];
  let take = () => {};
  const taken = new Promise<void>((resolve) => (take = resolve));
  let on!: LineEvents;
  const send = (bytes: Uint8Array) => told.push(new DataView(bytes.buffer).getUint32(1));
  const ways = new Ways(
    { send: (data) => void sent.push(data), close: () => {} },
    { hear: () => taken, moved: () => {} },
    (events) => ((on = events), { signal: () => {}, send, close: () => {} }),
  );
  ways.direct!.begin(() => {}, false);
  ways.direct!.hear({ way: 1, message: "offer" });
  on.open();
  ways.hear("way begin 1 0");
  on.hear(Uint8Array.of(1, 0, 0, 0, 0, 97));
  ways.wire.send("a");
  take();
  await taken;
  await Promise.resolve();
  ways.wire.send("b");
  expect(told).toEqual([0, 1]);
  on.closed();
  expect(sent.at(-1)).toBe("way lost 1 1 0");
});

test("little stays with the relay, and a line without use is given up", async () => {
  const { page, node, heard, lines } = connect();
  for (let at = 0; at < 20; at++) {
    page.wire.send(String(at));
    await pass(500);
  }
  expect(lines).toEqual([]);
  for (let at = 20; at < 60; at++) node.wire.send(String(at));
  await pass(70_000);
  expect(lines).toHaveLength(1);
  expect(lines[0]!.ends.map(({ isOpen }) => isOpen)).toEqual([false, false]);
  node.wire.send("60");
  await pass(100);
  expect(heard.page).toEqual(upTo(61).slice(20));
});

test("nothing is lost, doubled or overtaken, however lines go", async () => {
  let tried = 0;
  for (let seed = 1; seed <= 25; seed++) {
    let next = seed;
    const chance = () => (next = (next * 48_271) % 2_147_483_647) / 2_147_483_647;
    const { page, node, heard, lines, net } = connect();
    // It waits for its turn behind a file, and may come after its line was given up.
    net.signalMs = () => (chance() < 0.1 ? 20_000 * chance() : RELAY_MS);
    const sent = { page: 0, node: 0 };
    for (let at = 0; at < 12_000; at++) {
      if (chance() < 0.1) page.wire.send(String(sent.page++));
      if (chance() < 0.1) node.wire.send(String(sent.node++));
      const line = lines.at(-1);
      if (line && chance() < 0.001) {
        // Without a word, or one end first.
        if (chance() < 0.5) line.isCut = true;
        else line.ends[chance() < 0.5 ? 0 : 1]?.on.closed();
        net.isShut = chance() < 0.3;
      }
      if (line && chance() < 0.001) {
        // Or for a better one, of which one end hears at once and the other later.
        const { on } = line.ends[chance() < 0.5 ? 0 : 1] ?? line.ends[0]!;
        const changes = [() => on.again(), () => on.none(500 * chance()), () => page.hurry(), () => node.hurry()];
        changes[Math.floor(chance() * changes.length)]!();
      }
      await pass(1);
    }
    await pass(10_000);
    tried += lines.length;
    expect({ page: heard.page.length, node: heard.node.length }).toEqual({ page: sent.node, node: sent.page });
    expect(heard).toEqual({ page: upTo(sent.node), node: upTo(sent.page) });
  }
  expect(tried).toBeGreaterThan(25);
});

/** Both talk for so long. How many messages the relay had in each second. */
async function talk({ page, node, relayed }: ReturnType<typeof connect>, seconds: number): Promise<number[]> {
  const had: number[] = [];
  for (let second = 0; second < seconds; second++) {
    const before = relayed.page + relayed.node;
    for (let at = 0; at < 50; at++) {
      page.wire.send("a");
      node.wire.send("a");
      await pass(20);
    }
    had.push(relayed.page + relayed.node - before);
  }
  return had;
}

test("the relay takes over from a line that went without a word, and gives back to the next one", async () => {
  const ends = connect();
  await talk(ends, 3);
  for (let time = 1; time <= 3; time++) {
    ends.lines.at(-1)!.isCut = true;
    ends.net.isShut = true;
    const [, , third, fourth] = await talk(ends, 4);
    expect(third).toBeGreaterThan(50);
    expect(fourth).toBeGreaterThan(50);
    ends.net.isShut = false;
    // One that was tried while nothing went through has to be given up first.
    const after = await talk(ends, 70);
    expect(after.at(-1)).toBeLessThan(5);
  }
  expect(ends.heard.page).toHaveLength(ends.heard.node.length);
});

test("a line that is worse than the relay is given up, and tried again after a while", async () => {
  const ends = connect();
  await talk(ends, 5);
  ends.lines[0]!.ms = 500;
  const had = await talk(ends, 30);
  expect(had.slice(10).every((count) => count >= 100)).toBe(true);
  expect(ends.lines).toHaveLength(1);
  expect((await talk(ends, 20)).at(-1)).toBeLessThan(5);
});

test("a long way is no bad line", async () => {
  const ends = connect();
  ends.net.relayMs = 250;
  await talk(ends, 1);
  ends.lines[0]!.ms = 250;
  await talk(ends, 60);
  expect(ends.lines).toHaveLength(1);
});

test("where none goes through it is tried seldom", async () => {
  const ends = connect();
  ends.net.isShut = true;
  await talk(ends, 600);
  expect(ends.lines.length).toBeLessThan(7);
});

/** One end by itself, whose other end is the test. */
function alone(starts: boolean) {
  const sent: Data[] = [];
  const heard: Data[] = [];
  const dead: number[] = [];
  const lines: { on: LineEvents; isClosed: boolean; isGone: boolean; sent: number }[] = [];
  const dial: Dial = (on) => {
    const line = { on, isClosed: false, isGone: false, sent: 0 };
    lines.push(line);
    return {
      signal: () => {},
      send: () => {
        if (line.isGone) throw new Error("gone");
        line.sent++;
      },
      close: () => (line.isClosed = true),
    };
  };
  const ways: Ways = new Ways(
    { send: (data) => void sent.push(data), close: () => {} },
    {
      hear: (data) => {
        heard.push(data);
        ways.wire.send("answer");
      },
      moved: () => {},
      dead: () => dead.push(performance.now()),
    },
    dial,
  );
  ways.direct!.begin(() => {}, starts);
  return { ways, sent, heard, lines, dead };
}

test("what came early and was not taken when the line went is not taken twice", () => {
  const { ways, sent, heard, lines } = alone(false);
  ways.direct!.hear({ way: 1, message: "offer" });
  lines[0]!.on.open();
  for (const text of ["a", "b"]) lines[0]!.on.hear(Uint8Array.of(1, 0, 0, 0, 0, text.charCodeAt(0)));
  lines[0]!.isGone = true;
  ways.hear("way begin 1 0");
  expect(sent.at(-1)).toBe("way lost 1 1 0");
  expect(heard).toEqual(["a"]);
});

test("nothing goes over a line before the other end has said over the relay that it is on it", () => {
  const { ways, sent, lines } = alone(true);
  for (let at = 0; at < 30; at++) ways.hear("a");
  lines[0]!.on.open();
  ways.wire.send("b");
  expect([lines[0]!.sent, sent.at(-1)]).toEqual([0, "b"]);
  ways.hear("way begin 1 0");
  ways.wire.send("c");
  expect([lines[0]!.sent, sent.includes("c")]).toEqual([1, false]);
});

test("the end that was called waits for one that is asleep", () => {
  const { ways, lines, dead } = alone(false);
  ways.direct!.hear({ way: 1, message: "offer" });
  lines[0]!.on.open();
  ways.hear("way begin 1 0");
  ways.wire.send("a");
  jest.advanceTimersByTime(30_000);
  expect(dead).toEqual([]);
});

test("a tab out of sight, whose timers run once a second, leaves a line that went without a word", () => {
  const set = globalThis.setTimeout;
  const timers = spyOn(globalThis, "setTimeout").mockImplementation(((run: () => void, ms = 0) => {
    const now = performance.now();
    return set(run, Math.ceil((now + ms) / 1000) * 1000 - now);
  }) as never);
  try {
    const { ways, sent, lines } = alone(true);
    for (let at = 0; at < 30; at++) ways.hear("a");
    lines[0]!.on.open();
    ways.hear("way begin 1 0");
    ways.wire.send("b");
    for (let at = 0; at < 80 && !String(sent.at(-1)).startsWith("way lost"); at++) {
      if (String(sent.at(-1)).startsWith("way ask")) ways.hear("way told 1 0");
      jest.advanceTimersByTime(100);
    }
    expect(sent.at(-1)).toBe("way lost 1 0 0");
  } finally {
    timers.mockRestore();
  }
});

test("whoever only speaks hears over the line that the other end is there", async () => {
  const { page, lines, heardAt } = connect();
  for (let at = 0; at < 30; at++) page.wire.send("a");
  await pass(1000);
  expect(lines).toHaveLength(1);
  heardAt.length = 0;
  page.wire.send("b");
  await pass(1500);
  expect(heardAt.length).toBeGreaterThan(0);
});

test("it says how it leads there, how long that takes, and what became of the last line", async () => {
  const { page, lines } = connect();
  page.route("relay");
  await pass(3 * RELAY_MS);
  expect(page.route("relay")).toEqual({ by: "relay", ms: 2 * RELAY_MS, last: undefined });
  for (let at = 0; at < 30; at++) page.wire.send("a");
  await pass(1000);
  page.route("relay");
  await pass(1000);
  expect(page.route("relay")).toEqual({ by: "straight", ms: 2 * LINE_MS, last: undefined });
  lines[0]!.isCut = true;
  page.wire.send("b");
  await pass(3000);
  expect(page.route("relay")).toMatchObject({ by: "relay", last: { was: "broken" } });
});

test("the end that was called can give up a line for good, and allow one again", async () => {
  let isOff = false;
  const { page, node, heard, lines } = connect(() => isOff);
  const talk = async () => {
    for (let at = 0; at < 40; at++) {
      page.wire.send(String(at));
      await pass(50);
    }
  };
  await talk();
  expect([lines.length, page.route("relay").by]).toEqual([1, "straight"]);
  isOff = true;
  node.hurry();
  await talk();
  await talk();
  expect(page.route("relay").by).toBe("relay");
  isOff = false;
  node.hurry();
  await talk();
  expect(page.route("relay").by).toBe("straight");
  await pass(500);
  expect(heard.node).toEqual([...upTo(40), ...upTo(40), ...upTo(40), ...upTo(40)]);
});

test.each(["page", "node"] as const)("a line that opens as the %s is to have none does not open", async (end) => {
  let isOff = false;
  const ends = connect(() => isOff);
  ends.net.signalMs = () => 300;
  for (let at = 0; at < 30; at++) ends.page.wire.send("a");
  await pass(400);
  expect(ends.lines).toHaveLength(1);
  isOff = true;
  ends[end].hurry();
  for (let at = 0; at < 60; at++) {
    ends.page.wire.send("a");
    await pass(50);
    expect(ends.page.route("relay").by).toBe("relay");
  }
  isOff = false;
  ends[end].hurry();
  await pass(RELAY_MS + 1);
  expect(ends.page.route("relay").last).toBeUndefined();
});

test("one that was closed opens no more lines", () => {
  const { ways, lines } = alone(true);
  ways.wire.close();
  for (let at = 0; at < 60; at++) ways.hear("a");
  expect(lines).toEqual([]);
});

test("bytes stay bytes, and a text a text", async () => {
  const { page, heard } = connect();
  for (let at = 0; at < 40; at++) page.wire.send("");
  await pass(300);
  page.wire.send(Uint8Array.of(1, 2));
  page.wire.send("way lost 1 0");
  await pass(300);
  expect(heard.node.slice(40)).toEqual([Uint8Array.of(1, 2), "way lost 1 0"]);
});

test("an end that cannot do it hears nothing of it", () => {
  const sent: Data[] = [];
  const heard: Data[] = [];
  const socket = { send: (data: Data) => void sent.push(data), close: () => {} };
  const ways = new Ways(socket, { hear: (data) => void heard.push(data), moved: () => {} }, undefined);
  expect(ways.direct).toBeUndefined();
  for (let at = 0; at < 60; at++) ways.wire.send("a");
  ways.hear("way lost 1 0");
  expect(sent).toEqual(Array.from({ length: 60 }, () => "a"));
  expect(heard).toEqual(["way lost 1 0"]);
});
