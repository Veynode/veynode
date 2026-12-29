import { createIdentity } from "@veynode/crypto";
import { Connection, farWire, type Stream } from "@veynode/link";
import { expect, test } from "bun:test";

import { dialBy } from "./dial";

const dial = dialBy("127.0.0.1");

test("much goes to the other end without the relay", async () => {
  const [page, node] = await Promise.all([createIdentity(), createIdentity()]);
  const me = { name: "One", addresses: [] };
  let relayed = 0;
  const { promise: ready, resolve } = Promise.withResolvers<void>();
  const connections: { page?: Connection; node?: Connection } = {};
  const socketTo = (to: "page" | "node") => ({
    send: (data: string | Uint8Array) => {
      relayed++;
      queueMicrotask(() => ends[to].hear(data));
    },
    close: () => {},
  });
  const ends = {
    page: farWire(socketTo("node"), dial, () => connections.page),
    node: farWire(socketTo("page"), dial, () => connections.node),
  };
  const on = { ready: () => true, closed: () => {} };
  const stream = (its: Stream) => void (its.onMessage = (data) => its.send(data));
  connections.node = Connection.answer(ends.node.wire, node, me, { ...on, stream }, () => true);
  connections.page = Connection.start(ends.page.wire, page, node.publicKey, me, {
    ...on,
    ready: () => (resolve(), true),
    stream: () => {},
  });
  await ready;
  const way = connections.page.open("");
  /** Until so many in a row came back and the relay heard of none. */
  let straight = 0;
  let last = -1;
  while (straight < 50) {
    const before = relayed;
    const back = new Promise<string | Uint8Array>((heard) => (way.onMessage = heard));
    way.send(String(++last));
    expect(await back).toBe(String(last));
    straight = relayed === before ? straight + 1 : 0;
  }
  connections.page.close();
  connections.node.close();
}, 20_000);
