import { createIdentity } from "@veynode/crypto";
import { expect, jest, test } from "bun:test";

import { Connection, type Stream } from "./connection";
import { relayed } from "./relayed";

const KB = 1024;

/** Two ends, and in between a relay that has what was sent until `pass` gives the next of it to the other end. */
async function connect() {
  const [phone, mac] = await Promise.all([createIdentity(), createIdentity()]);
  const me = { name: "One", addresses: [] };
  const underway: { to: "phone" | "mac"; data: string | Uint8Array }[] = [];
  const overTo = (to: "phone" | "mac") =>
    relayed({ send: (data) => void underway.push({ to, data }), close: () => void (ends.closed = true) });
  const ends = { phone: overTo("mac"), mac: overTo("phone"), closed: false };
  let isReady = false;
  const streams: Stream[] = [];
  const said: string[] = [];
  const on = { closed: () => {} };
  const connections = {
    phone: Connection.start(ends.phone.wire, phone, mac.publicKey, me, {
      ...on,
      ready: () => (isReady = true),
      stream: (stream, why) => {
        stream.onMessage = (data) => said.push(`${why} ${data.length}`);
      },
    }),
    mac: Connection.answer(
      ends.mac.wire,
      mac,
      me,
      { ...on, ready: () => true, stream: (stream) => void streams.push(stream) },
      () => true,
    ),
  };
  /** Gives on what is there, once what is sealed has been sent. */
  const pass = async () => {
    await new Promise((resolve) => setTimeout(resolve, 1));
    const next = underway.shift();
    if (!next) return;
    for (const heard of ends[next.to].hear(next.data)) void connections[next.to].hear(heard);
  };
  const until = async (is: () => boolean) => {
    while (!is()) await pass();
  };
  await until(() => isReady);
  return { ...connections, ends, underway, said, until };
}

const bytesOf = (underway: { data: string | Uint8Array }[]) => underway.reduce((sum, { data }) => sum + data.length, 0);

test("only a little is on its way, and what is short does not wait for what is long", async () => {
  const { mac, underway, said, until } = await connect();
  const [file, terminal] = [mac.open("file"), mac.open("terminal")];
  file.send(new Uint8Array(1000 * KB));
  file.send("the end");
  terminal.send("a key");
  let most = 0;
  await until(() => {
    most = Math.max(most, bytesOf(underway));
    return said.includes("file 7");
  });
  expect(said).toEqual(["terminal 5", `file ${1000 * KB}`, "file 7"]);
  expect(most).toBeLessThan(500 * KB);
});

test("one that will not catch up is let go", async () => {
  const other = await connect();
  const stream = other.mac.open("file");
  for (let i = 0; i < 26; i++) stream.send(new Uint8Array(10_000 * KB));
  expect(other.ends.closed).toBe(false);
  stream.send(new Uint8Array(10_000 * KB));
  expect(other.ends.closed).toBe(true);
});

test("the words of a handshake go through as they are", () => {
  const sent: unknown[] = [];
  const { wire, hear } = relayed({ send: (data) => void sent.push(data), close: () => {} });
  wire.send('{"from":1}');
  expect(sent).toEqual(['{"from":1}']);
  expect(hear('{"to":2}')).toEqual(['{"to":2}']);
  expect(hear("12")).toEqual([]);
});

test("it fills a line and no more than that, also when the line changes", () => {
  jest.useFakeTimers();
  const start = performance.now();
  // 1000 bytes in each ms: a frame waits for those before it, and then travels.
  let delay = 5;
  let free = 0;
  let came = 0;
  const now = () => performance.now() - start;
  const there = relayed({ send: (data) => void setTimeout(() => here.hear(data), delay), close: () => {} });
  const here = relayed({
    send: (data) => {
      free = Math.max(free, now()) + data.length / 1000;
      setTimeout(() => ((came += data.length), there.hear(data)), free - now() + delay);
    },
    close: () => {},
  });
  let longest = 0;
  const next = () => {
    if (here.wire.room!()) return;
    here.wire.send(new Uint8Array(16 * KB));
    longest = Math.max(longest, free - now());
  };
  const goOn = setInterval(next, 1);
  const run = (seconds: number) => {
    [came, longest] = [0, 0];
    jest.advanceTimersByTime(seconds * 1000);
    return came / (seconds * 1_000_000);
  };
  run(2);
  delay = 100;
  run(13);
  expect(run(10)).toBeGreaterThan(0.85);
  expect(longest).toBeLessThan(500);
  clearInterval(goOn);
  jest.useRealTimers();
});

/** One end, what it sent, and a frame that the other end sends it. */
function end() {
  const sent: (string | Uint8Array)[] = [];
  const { wire, hear } = relayed({ send: (data) => void sent.push(data), close: () => {} });
  return { wire, hear, take: () => sent.splice(0) };
}
/** Two ends that both know by now that the other one knows bundles. */
function bundling() {
  const [here, there] = [end(), end()];
  here.wire.send(new Uint8Array(1));
  for (const data of here.take()) there.hear(data);
  jest.advanceTimersByTime(50);
  for (const data of there.take()) here.hear(data);
  here.wire.send(new Uint8Array(1));
  for (const data of here.take()) there.hear(data);
  there.wire.send(new Uint8Array(1));
  for (const data of there.take()) here.hear(data);
  return { here, there };
}

test("one from before gets each frame as it is, and hears of each soon", () => {
  jest.useFakeTimers();
  const { wire, hear, take } = end();
  // Its digits never begin with a 0.
  hear("10");
  wire.send(Uint8Array.of(1, 2), true);
  expect(take()).toEqual([Uint8Array.of(1, 2)]);
  expect(hear(new Uint8Array(12))).toEqual([new Uint8Array(12)]);
  jest.advanceTimersByTime(50);
  expect(take().map(Number)).toEqual([12]);
  jest.useRealTimers();
});

test("what may wait goes along with the next, in order, or by itself a moment later", () => {
  jest.useFakeTimers();
  const { here, there } = bundling();
  here.wire.send(Uint8Array.of(1), true);
  here.wire.send(Uint8Array.of(2), true);
  expect(here.take()).toEqual([]);
  here.wire.send(Uint8Array.of(3));
  const [bundle, ...rest] = here.take();
  expect(rest).toEqual([]);
  expect(there.hear(bundle!)).toEqual([Uint8Array.of(1), Uint8Array.of(2), Uint8Array.of(3)]);
  here.wire.send(Uint8Array.of(4), true);
  jest.advanceTimersByTime(20);
  expect(here.take().flatMap(there.hear)).toEqual([Uint8Array.of(4)]);
  jest.useRealTimers();
});

test("how much came is said along with a frame, and by itself only after a while", () => {
  jest.useFakeTimers();
  const { here, there } = bundling();
  jest.advanceTimersByTime(1000);
  [here, there].forEach(({ take }) => take());
  here.wire.send(new Uint8Array(100));
  here.take().forEach(there.hear);
  there.wire.send(new Uint8Array(1));
  expect(there.take()).toHaveLength(1);
  jest.advanceTimersByTime(1000);
  expect(there.take()).toEqual([]);
  here.wire.send(new Uint8Array(100));
  here.take().forEach(there.hear);
  jest.advanceTimersByTime(400);
  expect(there.take()).toEqual([]);
  jest.advanceTimersByTime(200);
  expect(there.take()).toHaveLength(1);
  jest.useRealTimers();
});

test("one that has no room left hears soon, also of little", () => {
  jest.useFakeTimers();
  const { here, there } = bundling();
  // By now it wants to see how long a round trip takes, for which the line has to be empty.
  jest.advanceTimersByTime(20_000);
  [here, there].forEach(({ take }) => take());
  here.wire.send(new Uint8Array(1));
  jest.advanceTimersByTime(9800);
  here.wire.send(new Uint8Array(1));
  here.take().forEach(there.hear);
  jest.advanceTimersByTime(60);
  expect(there.take()).toHaveLength(1);
  jest.useRealTimers();
});

test("a bundle that is not whole goes to the connection, which refuses it", () => {
  jest.useFakeTimers();
  const { here, there } = bundling();
  here.wire.send(new Uint8Array(9));
  const cut = (here.take()[0] as Uint8Array).slice(0, -1);
  expect(there.hear(cut)).toEqual([cut]);
  jest.useRealTimers();
});
