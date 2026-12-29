import { certify, createIdentity, createRoot } from "@veynode/crypto";
import type { SignedIn } from "@veynode/link";
import { type Certificate, type DeviceKind, RelayEnd } from "@veynode/protocol";
import { afterEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { AccountStore } from "../store/account-store";
import { Devices, nameOfMac, pack } from "./devices";
import { dialBy } from "./dial";

const ends: (() => unknown)[] = [];
afterEach(async () => {
  for (const end of ends.splice(0).toReversed()) await end();
});

type One = Awaited<ReturnType<Awaited<ReturnType<typeof account>>["add"]>>;

/** Devices of one account, and a relay between them that calls whom it is asked for. */
async function account() {
  const root = await createRoot();
  const all = new Map<string, One>();
  type Socket = Bun.ServerWebSocket<string | undefined>;
  const calls = new Map<string, { ends: Socket[]; answered: () => void }>();
  let called = 0;
  let relayed = 0;
  const relay = Bun.serve<string | undefined>({
    // Without a host it may get a port that another program has on 127.0.0.1, which then answers instead.
    hostname: "127.0.0.1",
    port: 0,
    fetch: async (request, server) => {
      const asked = new URL(request.url).searchParams;
      const to = asked.get("to");
      let call = asked.get("answer") ?? undefined;
      const other = to === null ? undefined : all.get(to);
      if (other) {
        called++;
        call = String(called);
        const answered = Promise.withResolvers<void>();
        calls.set(call, { ends: [], answered: answered.resolve });
        const socket = new WebSocket(`ws://127.0.0.1:${relay.port}/?answer=${call}`);
        socket.binaryType = "arraybuffer";
        socket.addEventListener("close", () => {
          // It was not taken.
          if (calls.get(call!)!.ends.length === 0) calls.delete(call!);
          answered.resolve();
        });
        other.devices.take(socket);
        await answered.promise;
      }
      return server.upgrade(request, { data: call }) ? undefined : new Response();
    },
    websocket: {
      open: (socket) => {
        const call = calls.get(socket.data ?? "");
        if (!call) return socket.close(RelayEnd.off);
        call.ends.push(socket);
        call.answered();
      },
      message: (socket, message) => {
        relayed++;
        const other = calls.get(socket.data!)!.ends.find((one) => one !== socket);
        other?.send(message);
      },
      close: (socket) => calls.get(socket.data ?? "")?.ends.forEach((one) => one.close()),
    },
  });
  ends.push(() => relay.stop(true));

  /** `controlled`: the others know that it is only controlled, and it pretends not to. */
  const add = async (name: string, kind: DeviceKind = "computer", controlled?: true) => {
    const identity = await createIdentity();
    const id = identity.publicKey;
    const own = await certify(root.privateKey, { account: "ann", id, kind });
    const certificate = controlled ? await certify(root.privateKey, { account: "ann", id, kind, controlled }) : own;
    const home = mkdtempSync(join(tmpdir(), "veynode-devices-"));
    const store = new AccountStore(home);
    const signIn = (members: { name: string; certificate: Certificate }[]) => {
      const directory = {
        devices: members.map((one) => ({ ...one, seen: 0, online: false })),
        removals: null,
        passkeys: [],
      };
      const gateway = `http://127.0.0.1:${relay.port}`;
      store.set({ gateway, account: "ann", identity, certificate: own, directory } as unknown as SignedIn);
    };
    signIn([]);
    let port = 0;
    /** What it says of where it is. */
    const place = { isHidden: false };
    let told = 0;
    const heard: string[] = [];
    const devices = new Devices({
      store,
      name: () => name,
      port: 0,
      dial: dialBy("127.0.0.1"),
      addresses: (at) => [`127.0.0.1:${place.isHidden ? 1 : (port = at)}`],
      devices: async () => (store.now()?.directory.devices ?? []).map((one) => ({ ...one, ...one.certificate.claims })),
      serve: (page, { port: from }, aside) => {
        page.onMessage = (data) => {
          heard.push(String(data));
          if (data === "long") aside(`${name} aside`);
          else page.send(`${name} to ${from}: ${String(data)}`);
        };
      },
      onChange: () => told++,
      onOff: () => {},
    });
    const one = { place, id, name, certificate, store, devices, signIn, heard, port: () => port, told: () => told };
    all.set(id, one);
    ends.push(
      () => rmSync(home, { recursive: true, force: true }),
      () => devices.stop(),
    );
    return one;
  };
  /** Until nothing goes through the relay any more. */
  const quiet = async () => {
    while (relay.pendingWebSockets > 0) await Bun.sleep(1);
  };
  return { add, called: () => called, relayed: () => relayed, quiet };
}
/** What these computers hear of the account. */
const tell = (computers: One[], members: One[]) =>
  Promise.all(
    computers.map(({ signIn, devices }) => {
      signIn(members);
      return devices.changed();
    }),
  );

/** A page of `from` that shows `to`: what it hears first, when it speaks before there is a connection. */
function page(from: One, to: One, words: string) {
  const stream = from.devices.open(to.id, 7);
  const closed = new Promise<string>((resolve) => (stream.onClose = () => resolve("closed")));
  const answer = new Promise<string>((resolve) => (stream.onMessage = (data) => resolve(String(data))));
  stream.send(words);
  return { closed, first: Promise.race([answer, closed]) };
}

test("two computers find each other through the relay, and are in the local network from then on", async () => {
  const { add, called, quiet } = await account();
  const [mac, mini] = [await add("Mac"), await add("Mini")];
  await tell([mac, mini], [mac, mini]);
  // Where it was before it moved.
  mac.store.setAddresses(mini.id, ["127.0.0.1:1"]);
  const pages = [page(mac, mini, "hello"), page(mac, mini, "long"), page(mac, mini, "hi")];
  expect(await Promise.all(pages.map(({ first }) => first))).toEqual([
    "Mini to 7: hello",
    "Mini aside",
    "Mini to 7: hi",
  ]);
  expect(called()).toBe(1);
  // Those that are open too.
  await quiet();
  expect(await page(mac, mini, "more").first).toBe("Mini to 7: more");
  expect(called()).toBe(1);
  expect(await page(mini, mac, "back").first).toBe("Mac to 7: back");
  expect(called()).toBe(1);
});

test.each([
  ["once the other computer is near", false],
  ["also when the other computer is in another network", true],
])("a connection over the relay goes on without it %s", async (_, isHidden) => {
  const { add, called, relayed } = await account();
  const [mac, mini] = [await add("Mac"), await add("Mini")];
  await tell([mac, mini], [mac, mini]);
  mini.place.isHidden = true;
  const stream = mac.devices.open(mini.id, 7);
  const heard: string[] = [];
  let next: (() => void) | undefined;
  stream.onMessage = (data) => {
    heard.push(String(data));
    next?.();
  };
  const say = async () => {
    const { promise, resolve } = Promise.withResolvers<void>();
    next = resolve;
    stream.send(String(heard.length));
    await promise;
  };
  await say();
  mini.place.isHidden = isHidden;
  // Until a hundred in a row went another way.
  for (let [before, at] = [relayed(), 0]; at < 100; at++) {
    await say();
    if (relayed() !== before) [before, at] = [relayed(), 0];
  }
  expect(called()).toBe(1);
  expect(heard).toEqual(heard.map((_, at) => `Mini to 7: ${at}`));
});

/** Hands on to this port, later. */
function slowDoor(port: number, ms: number): number {
  const early = new WeakMap<object, Uint8Array[]>();
  const door = Bun.listen<{ to?: Bun.Socket }>({
    hostname: "127.0.0.1",
    port: 0,
    socket: {
      open: async (from) => {
        from.data = {};
        early.set(from, []);
        await Bun.sleep(ms);
        const socket = {
          data: (_: unknown, bytes: Uint8Array) => void from.write(bytes),
          close: () => void from.end(),
        };
        from.data.to = await Bun.connect({ hostname: "127.0.0.1", port, socket });
        for (const bytes of early.get(from)!) from.data.to.write(bytes);
      },
      data: (from, bytes) => void (from.data.to?.write(bytes) ?? early.get(from)!.push(new Uint8Array(bytes))),
      close: (from) => void from.data.to?.end(),
    },
  });
  ends.push(() => door.stop(true));
  return door.port;
}

test("it says how a page here reaches another computer, and that none does", async () => {
  const { add } = await account();
  const [mac, mini] = [await add("Mac"), await add("Mini")];
  await tell([mac, mini], [mac, mini]);
  expect(mac.devices.route(mini.id)).toBeUndefined();
  const near = page(mac, mini, "hi");
  await near.first;
  expect(mac.devices.route(mini.id)).toMatchObject({ by: "network" });
  await mini.devices.stop();
  await near.closed;
  expect(mac.devices.route(mini.id)).toBeUndefined();
});

test("a computer that only answers by its name, and just in time, is reached", async () => {
  const { add, called } = await account();
  const [mac, mini] = [await add("Mac"), await add("Mini")];
  await tell([mac, mini], [mac, mini]);
  // It listens from then on.
  await page(mini, mac, "hello").first;
  const before = called();
  const silent = Bun.listen({ hostname: "127.0.0.1", port: 0, socket: { data: () => {} } });
  ends.push(() => silent.stop(true));
  mac.store.setAddresses(mini.id, [`127.0.0.1:${silent.port}`, `localhost:${slowDoor(mini.port(), 750)}`]);
  expect(await page(mac, mini, "hello").first).toBe("Mini to 7: hello");
  expect(called()).toBe(before);
});

test("without the gateway a computer may be there whose address is known", async () => {
  const { add } = await account();
  const [mac, mini] = [await add("Mac"), await add("Mini")];
  await tell([mac], [mac, mini]);
  mac.store.setAddresses(mini.id, ["127.0.0.1:1"]);
  expect(mac.devices.list()).toMatchObject([{ online: false }]);
  await mac.devices.told(false);
  expect(mac.devices.list()).toMatchObject([{ online: true }]);
  await mac.devices.told(true);
  expect(mac.devices.list()).toMatchObject([{ online: false }]);
});

test("only a device of the account comes in, whichever way it comes", async () => {
  const { add, called } = await account();
  const [mac, mini, stranger] = [await add("Mac"), await add("Mini"), await add("Stranger")];
  await tell([mac, mini], [mac, mini]);
  await tell([stranger], [mac, mini, stranger]);
  expect(await page(mini, mac, "hello").first).toBe("Mac to 7: hello");
  stranger.store.setAddresses(mac.id, [`127.0.0.1:${mac.port()}`]);
  expect(await page(stranger, mac, "hello").first).toBe("closed");
  expect(called()).toBe(2);
  expect(await page(mac, stranger, "hello").first).toBe("closed");
  expect(called()).toBe(2);
  expect(mac.heard).toEqual(["hello"]);
  const door = `http://127.0.0.1:${mac.port()}`;
  expect((await fetch(`${door}/link`)).status).toBe(404);
  // A page of the web that found the port.
  expect((await fetch(`${door}/peer`, { headers: { origin: "https://evil.example" } })).status).toBe(404);
});

test("a device that was removed is cut off at once, and all are when this computer signs out", async () => {
  const { add } = await account();
  const [mac, mini, phone] = [await add("Mac"), await add("Mini"), await add("Phone", "browser")];
  await tell([mac, mini, phone], [mac, mini, phone]);
  const pages = [page(mini, mac, "hello"), page(mac, mini, "hello"), page(phone, mac, "hello")];
  await Promise.all(pages.map(({ first }) => first));
  await tell([mac], [mac, phone]);
  expect(await Promise.all([pages[0]!.closed, pages[1]!.closed])).toEqual(["closed", "closed"]);
  // No other computer may come, so nobody listens.
  await expect(fetch(`http://127.0.0.1:${mac.port()}/peer`)).rejects.toThrow();
  expect(await page(phone, mac, "still here").first).toBe("Mac to 7: still here");
  mac.store.set(undefined);
  void mac.devices.changed();
  expect(await pages[2]!.closed).toBe("closed");
  expect(await page(phone, mac, "hello").first).toBe("closed");
});

test("pages hear of the other computers when something of them changes", async () => {
  const { add } = await account();
  const [mac, mini, studio] = [await add("Mac"), await add("Mini"), await add("Studio")];
  const phone = await add("Phone", "browser");
  await tell([mac, mini], [studio, mac, phone, mini]);
  expect(mac.devices.list()).toEqual([
    { id: mini.id, name: "Mini", online: false },
    { id: studio.id, name: "Studio", online: false },
  ]);
  const before = mac.told();
  await tell([mac], [mini, studio, mac]);
  expect(mac.told()).toBe(before);
  await page(mini, mac, "hello").first;
  await mac.devices.changed();
  expect(mac.devices.list()[0]).toMatchObject({ name: "Mini", online: true });
  expect(mac.told()).toBe(before + 1);
});

test("a message with an address that signs somebody in is not packed, and one with any other is", () => {
  const isPacked = (...urls: string[]) =>
    pack(new TextEncoder().encode(JSON.stringify(urls.map((url) => ({ kind: "web", url }))))) !== undefined;
  expect(isPacked("https://a.test/", "https://a.test/?page=2#top")).toBe(true);
  expect(isPacked("https://a.test/hidden?q=overflow+hidden", "https://a.test/#")).toBe(true);
  expect(isPacked("https://a.test/", "http://localhost:8888/tree?token=1f")).toBe(false);
  expect(isPacked("https://ann:1f@a.test/")).toBe(false);
});

test("no computer lets in one that is only controlled, whatever that one and the relay say", async () => {
  const { add } = await account();
  const [mac, eve] = [await add("Mac"), await add("Eve", "computer", true)];
  await tell([mac, eve], [mac, eve]);
  expect(await page(eve, mac, "hello").first).toBe("closed");
  expect(await page(mac, eve, "hello").first).toBe("Eve to 7: hello");
  // Not over the connection that is there now, and not in the local network either.
  expect(await page(eve, mac, "hello").first).toBe("closed");
  eve.store.setAddresses(mac.id, [`127.0.0.1:${mac.port()}`]);
  expect(await page(eve, mac, "hello").first).toBe("closed");
  expect(mac.heard).toEqual([]);
});

test("a page on a computer that is only controlled hears so, and whether the others reach it", async () => {
  const { add } = await account();
  const [mac, box] = [await add("Mac"), await add("Box", "computer", true)];
  await tell([mac, box], [mac, box]);
  expect(mac.devices.controlled).toBeUndefined();
  box.store.set({ ...box.store.now()!, certificate: box.certificate });
  await box.devices.changed();
  expect(box.devices.controlled).toEqual({ reached: true });
  const before = box.told();
  await box.devices.told(false);
  expect(box.devices.controlled).toEqual({ reached: false });
  expect(box.told()).toBe(before + 1);
});

test("a Mac is called what its settings say, and not what the network calls its address", () => {
  const from = (names: Record<string, string>) => nameOfMac((what) => names[what], "somebodys-macbook-air.home");
  expect(from({ ComputerName: "Ann’s Mac", LocalHostName: "Anns-Mac" })).toBe("Ann’s Mac");
  expect(from({ ComputerName: "", LocalHostName: "Anns-Mac" })).toBe("Anns-Mac");
  expect(from({})).toBe("somebodys-macbook-air.home");
});
