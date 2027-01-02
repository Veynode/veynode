import {
  type About,
  Connection,
  type Dial,
  type Events,
  farWire,
  MOST_AT_ONCE,
  relaySocket,
  type SignedIn,
  type Stream,
  type Wire,
} from "@veynode/link";
import {
  type Computer,
  type Device,
  type OnlyControlled,
  RelayEnd,
  type Route,
  withoutSecrets,
} from "@veynode/protocol";
import { hostname, networkInterfaces } from "node:os";

import type { AccountStore } from "../store/account-store";
import { gatewaySocket } from "./gateway-socket";
import { either, isByCable, LINE, nearElse, NearLines } from "./near-lines";
import { nearWays } from "./near-wire";

/** For all addresses in the local network together. Away from home nobody is there, or somebody else. */
const NEAR_MS = 900;
/** The relay waits ten seconds for the other computer. A network that swallows everything says nothing for minutes. */
const FAR_MS = 20_000;
/** An address by a name or by a cable has so long less than the others. */
const SPARE_MS = 250;
/** How often it looks whether this computer is in other networks, or at another cable. */
const LOOK_MS = 3000;
/** A page that is loaded again finds the connection still there. */
const REST_MS = 60_000;
/** Connections of which nobody knows yet who they are. Those in the local network leave room for those from the relay. */
const MOST_STRANGERS = 32;
/** What may wait for a computer that takes it slowly. */
const MAX_WAITING_BYTES = 260 * 1024 * 1024;
/** So long the name of this computer is not looked up again: a Mac has to be asked with a program. */
const NAME_MS = 60_000;

export type DevicesOptions = {
  store: AccountStore;
  /** Those of the account, with their names. */
  devices: () => Promise<Device[]>;
  /** What this one is called now. */
  name: () => string;
  /** Where other computers in the local network connect. The port is open only while the account has any. */
  port: number;
  /**
   * A page on another device wants to see this computer. `from`: which device, and the port of the node it is served by,
   * if that is one. `aside` tells the page something that is long, and does not hold up the rest.
   * `since`: see `Browser`.
   */
  serve: (
    page: Stream,
    from: { device: string; port: number },
    aside: (...messages: (string | Uint8Array)[]) => void,
    since: string | undefined,
  ) => void;
  /** `list` says something else, or this computer is signed in to another account, or to none. */
  onChange: () => void;
  /** The relay says that a computer is off, which the gateway tells nobody by itself. */
  onOff: () => void;
  /** How a browser gets here without the relay, and a computer from another network. */
  dial?: Dial | undefined;
  /** Whether it may: the person can keep all to the relay, or to the network it is reached by. */
  hasLines?: () => boolean;
  /** Where this computer can be reached, for others on its networks. */
  addresses?: (port: number) => string[];
};

/**
 * What a Mac is called in its settings. `ask`: the answer of `scutil --get`, if it has one. Its host name is only the last
 * choice: unless somebody set one it comes from the network, where a router may still have the name of the computer that
 * had this address before.
 */
export const nameOfMac = (ask: (what: string) => string | undefined, host: string): string =>
  ask("ComputerName") || ask("LocalHostName") || host;

function askMac(what: string): string | undefined {
  try {
    const { success, stdout } = Bun.spawnSync(["/usr/sbin/scutil", "--get", what], { stderr: "ignore", timeout: 1000 });
    return success ? stdout.toString().trim() : undefined;
  } catch {
    return undefined;
  }
}

let called: { name: string; at: number } | undefined;

/** What its system calls this computer. */
export function thisComputer(): string {
  if (called && performance.now() - called.at < NAME_MS) return called.name;
  const host = hostname().replace(/\.local$/, "");
  called = { name: process.platform === "darwin" ? nameOfMac(askMac, host) : host, at: performance.now() };
  return called.name;
}

/** The way to another computer, which all pages here share. `pages`: what the pages hear, by the names it knows them by. */
type Call = {
  pages: Map<string, Stream>;
  ready: Promise<Connection>;
  connection?: Connection;
  rest?: Timer;
};
const notFound = () => new Response("Not found", { status: 404 });
/** What has come to the port: a connection, or a line of one. */
type Came = {
  line: ReturnType<NearLines["take"]>;
  connection?: Connection | undefined;
  hear?: (data: string | Uint8Array) => void;
  hurry?: () => void;
};
type Try = { ready: Promise<Connection>; end: () => void };

/**
 * The other devices of the person's account: those that come to this computer, and the computers that a page here wants
 * to see. Who belongs to the account say the certificates that `AccountClient` has looked at, and no gateway or relay: so
 * in the local network they also find each other without either.
 */
export class Devices {
  /** By device, whichever side began. */
  readonly #live = new Map<string, Set<Connection>>();
  readonly #strangers = { near: new Set<Connection>(), far: new Set<Connection>() };
  readonly #calls = new Map<string, Call>();
  /** Once `list` has what this computer knew when it was stopped. */
  readonly listed: Promise<void>;
  readonly #lines = new NearLines(() => this.#addresses());
  /** What tells the ways to other computers that the networks are others now. */
  readonly #hurries = new Set<() => void>();
  /** The same for those that came to this one. */
  readonly #answered = new Set<() => void>();
  readonly #routes = new WeakMap<Connection, () => Route>();
  #looks: Timer | undefined;
  #listener: Bun.Server<Came> | undefined;
  /** This computer, as it is signed in now. */
  #me: string | undefined;
  #list: Computer[] = [];
  #said = "";
  #tells = 0;
  #pages = 0;
  #isTold = true;
  #isStopped = false;

  constructor(private readonly options: DevicesOptions) {
    this.listed = this.changed();
  }

  /** The other computers, by name. */
  list(): Computer[] {
    return this.#list;
  }

  /** What they know this one by. */
  get here(): string | undefined {
    return this.#me;
  }

  /** Where others in the local network connect, if they may. */
  get port(): number | undefined {
    return this.#listener?.port;
  }

  /** Undefined: it is not only controlled. */
  get controlled(): OnlyControlled | undefined {
    return this.options.store.isControlled ? { reached: this.#isTold } : undefined;
  }

  /** The account has other devices now, or it is another one. */
  changed(): Promise<void> {
    const { store } = this.options;
    const me = store.now()?.identity.publicKey;
    const isAnother = me !== this.#me;
    this.#me = me;
    for (const [id, all] of this.#live)
      if (isAnother || !store.has(id)) for (const connection of [...all]) connection.close();
    this.#listen();
    return this.#tell();
  }

  /** Whether the gateway says who is there. While it does not, one whose address is known may be there all the same. */
  told(isTold: boolean): Promise<void> {
    this.#isTold = isTold;
    return this.#tell();
  }

  /** A device calls through the relay, and this socket leads to it. */
  take(socket: WebSocket): void {
    const dial = this.#ifAllowed(either(this.#lines.answer, this.options.dial));
    const { wire, hear, hurry } = farWire(socket as Wire, dial, () => connection);
    const connection = this.#answer({ ...wire, pack }, this.#strangers.far);
    if (!connection) return socket.close();
    this.#answered.add(hurry);
    socket.onmessage = ({ data }: MessageEvent<string | ArrayBuffer>) => {
      hear(plain(data));
    };
    socket.onclose = () => {
      this.#answered.delete(hurry);
      connection.ended();
    };
  }

  /**
   * A way for a page here to that computer's node. What the page says before there is one goes with it then, and without
   * one it closes. `port`: of the node here. `since`: see `Browser`.
   */
  open(id: string, port: number, since?: string): Stream {
    const call = this.#call(id);
    const page = String(++this.#pages);
    const early: (string | Uint8Array)[] = [];
    let way: Stream | undefined;
    const leave = () => {
      if (!call.pages.delete(page) || call.pages.size > 0) return;
      call.rest = setTimeout(() => call.connection?.close(), REST_MS);
    };
    const stream: Stream = {
      send: (data) => {
        if (way) way.send(data);
        // Copied, as its buffer is used again.
        else early.push(typeof data === "string" ? data : new Uint8Array(data));
      },
      close: () => {
        leave();
        way?.close();
      },
      waits: () => way?.waits() ?? 0,
      onMessage: () => {},
      onClose: () => {},
    };
    const lost = () => {
      if (!call.pages.has(page)) return;
      leave();
      stream.onClose();
    };
    call.pages.set(page, stream);
    call.ready.then((connection) => {
      if (!call.pages.has(page)) return;
      // It went again in this moment, and would say nothing of it any more.
      if (!this.#isLive(id, connection)) return lost();
      way = connection.open([port, page, ...(since ? [since] : [])].join("/"));
      way.onMessage = (data) => stream.onMessage(data);
      way.onClose = lost;
      for (const data of early.splice(0)) way.send(data);
    }, lost);
    return stream;
  }

  /** How a page here reaches that computer now. Undefined: none does. */
  route(id: string): Route | undefined {
    const connection = this.#calls.get(id)?.connection;
    return connection && this.#isLive(id, connection) ? this.#routes.get(connection)?.() : undefined;
  }

  /** `hasLines` says something else now. */
  linesChanged(): void {
    for (const hurry of [...this.#hurries, ...this.#answered]) hurry();
  }

  #ifAllowed =
    (dial: Dial): Dial =>
    (on, starts) => {
      if (this.options.hasLines?.() === false) throw new Error("There are to be no lines");
      return dial(on, starts);
    };

  async stop(): Promise<void> {
    this.#isStopped = true;
    clearInterval(this.#looks);
    for (const all of [...Object.values(this.#strangers), ...this.#live.values()])
      for (const connection of [...all]) connection.close();
    await this.#listener?.stop(true);
  }

  #isLive = (id: string, connection: Connection) => this.#live.get(id)?.has(connection) ?? false;

  #call(id: string): Call {
    const before = this.#calls.get(id);
    if (before && (!before.connection || this.#isLive(id, before.connection))) {
      clearTimeout(before.rest);
      return before;
    }
    const pages: Call["pages"] = new Map();
    const call: Call = { pages, ready: this.#connect(id, pages) };
    this.#calls.set(id, call);
    call.ready.then(
      (connection) => (call.connection = connection),
      () => this.#calls.delete(id),
    );
    return call;
  }

  async #connect(id: string, pages: Call["pages"]): Promise<Connection> {
    const { store } = this.options;
    const now = store.now();
    if (!now || !store.has(id) || id === this.#me) throw new Error("This computer is not one of the account");
    if (store.isControlled) throw new Error("This computer is only controlled, and uses no other one");
    // It answers something long, and bytes with their answer, on a stream of their own.
    const aside: Events["stream"] = (stream, page) => {
      const to = pages.get(page);
      if (to) stream.onMessage = (data) => to.onMessage(data);
      else stream.close();
    };
    const tryNear = (addresses: string[]) => {
      const dial = (address: string) => this.#dial(id, now, [`ws://${address}/peer`], aside, address);
      // A cable is pulled out more easily than a network goes. So it is only the first way where there is no other, and
      // else a line beside it. A name may stand for either.
      const [spare, usual] = [addresses.filter(isSpare), addresses.filter((address) => !isSpare(address))];
      return first(usual.map(dial), NEAR_MS, spare.map(dial));
    };
    const tried = store.addresses(id);
    const found = await tryNear(tried);
    if (found) return found;
    const far = await first([this.#dial(id, now, await relaySocket(now, { to: id }), aside)], FAR_MS);
    if (!far) throw new Error("The other computer cannot be reached");
    // It has just said where it is, which may be in the same room.
    const near = await tryNear(store.addresses(id).filter((address) => !tried.includes(address)));
    // Not at once: that computer may not have heard yet that this is it, and would take it for gone in between.
    if (near) setTimeout(() => far.close(), NEAR_MS);
    return near ?? far;
  }

  /** `near`: the address, for a socket that leads there straight. */
  #dial(
    id: string,
    { identity }: SignedIn,
    [url, protocols]: [url: string, protocols?: string[]],
    stream: Events["stream"],
    near?: string,
  ): Try {
    const { promise: ready, resolve, reject } = Promise.withResolvers<Connection>();
    const socket = near === undefined ? gatewaySocket(url, protocols) : new WebSocket(url, protocols);
    socket.binaryType = "arraybuffer";
    let connection: Connection | undefined;
    const nearer = this.#lines.dialTo(near);
    // In different networks they reach each other as a browser does.
    const dial = this.#ifAllowed(near === undefined ? nearElse(nearer, this.options.dial) : nearer);
    const to = () => connection;
    const { wire, hear, hurry, route } =
      near === undefined
        ? farWire(socket as Wire, dial, to)
        : nearWays(socket as Wire, () => socket.bufferedAmount, dial, to);
    socket.onopen = () => {
      const on = this.#events(identity.publicKey, () => connection!, { stream, ready: resolve, closed: reject });
      connection = Connection.start(wire, identity, id, this.#about(), on);
      this.#hurries.add(hurry);
      this.#routes.set(connection, () => route(near === undefined ? "relay" : isByCable(near) ? "cable" : "network"));
      if (this.#looks) return;
      this.#networks = networksHere();
      this.#looks = setInterval(this.#look, LOOK_MS);
    };
    socket.onmessage = ({ data }: MessageEvent<string | ArrayBuffer>) => {
      hear(plain(data));
    };
    socket.onclose = ({ code }) => {
      this.#hurries.delete(hurry);
      if (code === RelayEnd.off) this.options.onOff();
      if (connection) connection.ended();
      else reject(new Error("Nobody is there"));
    };
    const end = () => {
      (connection ?? socket).close();
      reject(new Error("It took too long"));
    };
    return { ready, end };
  }

  /** Somebody comes. Undefined: nobody may. */
  #answer(wire: Wire, strangers: Set<Connection>): Connection | undefined {
    const { store, serve } = this.options;
    const now = store.now();
    if (!now || strangers.size >= MOST_STRANGERS) return undefined;
    const settled = () => void strangers.delete(connection);
    let device = "";
    const connection: Connection = Connection.answer(
      wire,
      now.identity,
      this.#about(),
      this.#events(now.identity.publicKey, () => connection, {
        ready: (_, id) => {
          device = id;
          settled();
        },
        closed: settled,
        stream: (stream, why) => {
          // As `open` says it. A browser has no node of its own, and one connection for each page.
          const [port, page = "", since] = why.split("/");
          serve(
            stream,
            { device, port: Number(port) },
            (...messages) => {
              const own = connection.open(page);
              for (const message of messages) own.send(message);
              own.close();
            },
            since,
          );
        },
      }),
      (from) => store.mayCome(from),
    );
    strangers.add(connection);
    return connection;
  }

  /** `me`: this computer, as the other one knows it by this connection. */
  #events(
    me: string,
    connection: () => Connection,
    on: Pick<Events, "stream" | "closed"> & { ready: (connection: Connection, id: string) => void },
  ): Events {
    const { store } = this.options;
    let id: string | undefined;
    return {
      ready: (key, { addresses }) => {
        // Removed or signed out in this moment.
        if (this.#isStopped || this.#me !== me || !store.has(key)) return false;
        id = key;
        this.#live.set(key, (this.#live.get(key) ?? new Set()).add(connection()));
        store.setAddresses(key, addresses);
        void this.#tell();
        on.ready(connection(), key);
        return true;
      },
      stream: on.stream,
      closed: (reason) => {
        on.closed(reason);
        const all = id === undefined ? undefined : this.#live.get(id);
        if (!all?.delete(connection()) || all.size > 0) return;
        this.#live.delete(id!);
        void this.#tell();
      },
    };
  }

  /** The names are encrypted, so it takes a moment. */
  async #tell(): Promise<void> {
    const nth = ++this.#tells;
    const devices = await this.options.devices();
    if (nth !== this.#tells) return;
    const isThere = ({ id, online }: Device) =>
      online || this.#live.has(id) || (!this.#isTold && this.options.store.addresses(id).length > 0);
    this.#list = devices
      .filter(({ id, kind }) => kind === "computer" && id !== this.#me)
      .map((device) => ({
        ...{ id: device.id, name: device.name, online: isThere(device) },
        ...(device.controlled && { controlled: true as const }),
      }))
      .toSorted((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
    const said = JSON.stringify([this.#me, this.#list, this.controlled]);
    if (said === this.#said) return;
    this.#said = said;
    this.options.onChange();
  }

  #networks = "";
  /** Whoever has a cable plugged in does not want to wait for the next try. */
  #look = (): void => {
    if (this.#hurries.size === 0) {
      clearInterval(this.#looks);
      this.#looks = undefined;
      return;
    }
    const networks = networksHere();
    if (networks === this.#networks) return;
    this.#networks = networks;
    for (const hurry of this.#hurries) hurry();
  };

  #about = (): About => ({ name: this.options.name().slice(0, 100) || "Computer", addresses: this.#addresses() });

  #addresses(): string[] {
    const port = this.#listener?.port;
    return port === undefined ? [] : (this.options.addresses ?? addressesHere)(port);
  }

  /** Opens the port when a computer may come, and closes it when none does. A browser comes through the relay. */
  #listen(): void {
    const others = this.options.store
      .now()
      ?.directory.devices.some(
        ({ certificate: { claims } }) => claims.kind === "computer" && !claims.controlled && claims.id !== this.#me,
      );
    if (this.#isStopped || !others) {
      void this.#listener?.stop();
      this.#listener = undefined;
      return;
    }
    if (this.#listener) return;
    try {
      this.#listener = this.#serve();
    } catch (error) {
      console.warn("Other computers reach this one only through the relay:", error);
    }
  }

  #serve() {
    return Bun.serve<Came>({
      hostname: "0.0.0.0",
      port: this.options.port,
      fetch: (request, server) => {
        // A browser always says from which page it asks, and no page has business here.
        const { pathname, searchParams } = new URL(request.url);
        const word = pathname === LINE && !request.headers.has("origin") ? searchParams.get("word") : null;
        if (word && !request.headers.has("upgrade")) return this.#lines.load(word) ?? notFound();
        const line = word ? this.#lines.take(word) : undefined;
        const isMeant = (pathname === "/peer" || line) && !request.headers.has("origin");
        if (isMeant && server.upgrade(request, { data: { line } })) return undefined;
        line?.closed();
        return notFound();
      },
      websocket: {
        maxPayloadLength: MOST_AT_ONCE,
        // A frame that is left out would end the connection: rather that than a wait without end.
        backpressureLimit: MAX_WAITING_BYTES,
        closeOnBackpressureLimit: true,
        open: (socket) => {
          const bare = {
            send: (data: string | Uint8Array) => void socket.send(data),
            close: () => socket.close(),
          };
          const { data } = socket;
          if (data.line) return data.line.open(bare);
          const ahead = () => socket.getBufferedAmount();
          const dial = this.#ifAllowed(this.#lines.answer);
          const { wire, hear, hurry } = nearWays(bare, ahead, dial, () => data.connection);
          data.hear = hear;
          data.connection = this.#answer(wire, this.#strangers.near);
          if (!data.connection) return socket.close();
          data.hurry = hurry;
          this.#answered.add(hurry);
        },
        message: ({ data }, message) => {
          if (!data.line) data.hear?.(plain(message));
          else if (typeof message !== "string") data.line.hear(new Uint8Array(message));
        },
        close: ({ data }) => {
          if (data.hurry) this.#answered.delete(data.hurry);
          if (data.line) data.line.closed();
          else data.connection?.ended();
        },
      },
    });
  }
}

/** The first that is there in time. The others are ended. `spares`: only when none of `tries` is there soon after it. */
async function first(tries: Try[], ms: number, spares: Try[] = []): Promise<Connection | undefined> {
  const end = (but?: Try) => [...tries, ...spares].filter((one) => one !== but).forEach((one) => one.end());
  const late = setTimeout(end, ms);
  const any = (of: Try[]) => Promise.any(of.map((one) => one.ready.then(() => one)));
  const best = any(tries);
  const spare = any(spares).then((one) => {
    // It would end this one too.
    clearTimeout(late);
    return Promise.race([best.catch(() => one), Bun.sleep(SPARE_MS).then(() => one)]);
  });
  const found = await Promise.any([best, spare]).catch(() => undefined);
  clearTimeout(late);
  end(found);
  return await found?.ready;
}

/**
 * Nobody after this can: what is encrypted does not get shorter. A message stays as it is when a whole value in it is an
 * address with a secret that its name gives away, as that of a tab or of an MCP server may be: see `rounded` in
 * packages/link.
 */
export function pack(bytes: Uint8Array): Uint8Array | undefined {
  const addresses = new TextDecoder().decode(bytes).match(/"https?:\/\/[^"\s\\]+"/g) ?? [];
  if (addresses.some((quoted) => hasSecret(quoted.slice(1, -1)))) return undefined;
  return Bun.deflateSync(bytes as Uint8Array<ArrayBuffer>, { library: "libdeflate" });
}

/** `withoutSecrets` also leaves out a bare # at the end, which is none. */
const hasSecret = (url: string) => URL.canParse(url) && withoutSecrets(url) !== new URL(url).href.replace(/#$/, "");

/** Copied: a socket may use its buffer again, and a frame waits for its turn. */
const plain = (data: string | ArrayBuffer | Uint8Array) => (typeof data === "string" ? data : new Uint8Array(data));

/** This computer's numbers in the networks it is in. */
export const numbersHere = (): string[] => allNumbers().filter((address) => !isByCable(address));
const allNumbers = (): string[] =>
  Object.values(networkInterfaces())
    .flatMap((one) => one ?? [])
    .filter(({ family, internal }) => family === "IPv4" && !internal)
    .map(({ address }) => address);

const cablesHere = (): string[] => allNumbers().filter(isByCable);
const networksHere = (): string => allNumbers().join();
/** By a cable, or by a name. */
const isSpare = (address: string) => isByCable(address) || !/^[\d.]+:/.test(address);

/** Its name in the local network first: that stays when its number changes. */
function addressesHere(port: number): string[] {
  const names = hostname().endsWith(".local") ? [hostname()] : [];
  const all = [...[...names, ...numbersHere()].slice(0, 8), ...cablesHere().slice(0, 4)];
  return all.map((host) => `${host}:${port}`);
}
