import type { Stream } from "@veynode/link";
import {
  isLocalAddress,
  type Localhost,
  LOCALHOSTS_SINCE,
  type NodeMessage,
  type Route,
  speaksWith,
} from "@veynode/protocol";
import { connect, createServer, type Server, type Socket } from "node:net";

import { Tunnel } from "./tunnel";

/** A server may listen on only one of them, as many that are written in JavaScript do. */
const LOOPBACK = ["127.0.0.1", "::1"];
/** So often it looks whether the server is still there, while it answers nobody. */
const LOOK_MS = 5_000;
/** One that starts again, as after a change to its settings, is back within this. */
const GONE_MS = 20_000;
/** Without any connection it ends after this. A page that reloads itself after a change always has one. */
const IDLE_MS = 30 * 60_000;
/** The way to that computer is found within this, or not at all. */
const REACH_MS = 40_000;
/** A page that lost its server asks for it each second. That computer is not called as often. */
const AGAIN_MS = 5_000;
/** So many ports are tried after the one that is taken, before any that is free. */
const NEXT_PORTS = 20;
/** Over the relay, both ways together: it counts its messages, and has other things to pass on. After a pause a page comes faster. */
const RELAY_BYTES_PER_S = 1024 * 1024;
const RELAY_AT_ONCE_MS = 3_000;

const portOf = ({ port, protocol }: URL): number => (port === "" ? (protocol === "https:" ? 443 : 80) : Number(port));

/** Connects to this computer itself. An error says that nobody is there. */
async function connectTo(port: number, hosts = LOOPBACK): Promise<{ socket: Socket; host: string }> {
  let why: unknown;
  for (const host of hosts) {
    const { promise, resolve, reject } = Promise.withResolvers<Socket>();
    const socket = connect({ host, port, allowHalfOpen: true });
    socket.once("connect", () => resolve(socket));
    socket.once("error", reject);
    try {
      return { socket: await promise, host };
    } catch (error) {
      why = error;
    }
  }
  throw why;
}

/** At once by both, as on Windows a no takes two seconds. */
const isThere = async (port: number) =>
  await Promise.any(LOOPBACK.map((host) => connectTo(port, [host]).then(({ socket }) => socket.destroy()))).then(
    () => true,
    () => false,
  );

/**
 * Lets another computer of the account at one port of this one, on this computer itself and never in its network. All that
 * comes looks as if it came from here, so not at Veynode's `own` ports, whichever these are by then.
 */
export async function giveLocalhost(
  port: number,
  stream: Pick<Stream, "send">,
  isOwn: (port: number) => Promise<boolean>,
): Promise<Pick<Tunnel, "hear" | "close">> {
  /** Where it answered last comes first: on Windows it takes two seconds to hear that nobody is at the other one. */
  let hosts = LOOPBACK;
  const reach = async () => {
    if (await isOwn(port)) throw new Error("This is Veynode itself, which no other computer gets at in this way");
    const { socket, host } = await connectTo(port, hosts);
    hosts = [host, ...LOOPBACK.filter((one) => one !== host)];
    return socket;
  };
  const first = await reach().catch((error: NodeJS.ErrnoException) => {
    throw error.code === undefined ? error : new Error(`Nothing answers at localhost:${port} on that computer`);
  });
  first.destroy();
  const tunnel = new Tunnel({ send: (frame, mayWait) => stream.send(frame, false, mayWait), connect: reach });
  let thereAt = Date.now();
  let isLooking = false;
  const looks = setInterval(async () => {
    if (isLooking) return;
    isLooking = true;
    if (tunnel.isAnswered || (await isThere(port))) thereAt = Date.now();
    isLooking = false;
    if (Date.now() - thereAt < GONE_MS) return;
    clearInterval(looks);
    tunnel.over();
  }, LOOK_MS);
  return {
    hear: (frame) => tunnel.hear(frame),
    close: () => {
      clearInterval(looks);
      tunnel.close();
    },
  };
}

type Options = {
  /** A way to that computer's node, as a page has it. */
  open: (computer: string) => Stream;
  route: (computer: string) => Route | undefined;
  onChange: () => void;
};

/** What is at `localhost` on another computer, at `localhost` on this one: while a browser here shows a page of it. */
export class Localhosts {
  readonly #options: Options;
  readonly #all = new Map<string, Promise<Away>>();
  #open: Away[] = [];

  constructor(options: Options) {
    this.#options = options;
  }

  list(): Localhost[] {
    return this.#open.map(({ told }) => told);
  }

  /** The ports here behind which another computer is. */
  get ports(): number[] {
    return this.#open.map(({ port }) => port);
  }

  /** Answers with the address at which a browser here finds that page. */
  async open({ computer, url, sessionId }: Omit<Localhost, "id">): Promise<string> {
    const address = new URL(url);
    if (!isLocalAddress(url) || !/^https?:$/.test(address.protocol))
      throw new Error("This is no page of that computer itself");
    const id = `${computer} ${portOf(address)}`;
    let away = this.#all.get(id);
    if (!away) {
      away = Away.begin({ id, computer, url, sessionId }, portOf(address), this.#options, () => this.#ended(id));
      this.#all.set(id, away);
      away.then(
        (one) => {
          // It may have been ended before it was there.
          if (this.#all.get(id) !== away) return one.end();
          this.#open.push(one);
          this.#options.onChange();
        },
        () => this.#all.get(id) === away && this.#all.delete(id),
      );
    }
    return addressHere(url, (await away).port);
  }

  end(id: string): void {
    void this.#all.get(id)?.then(
      (one) => one.end(),
      () => {},
    );
    this.#ended(id);
  }

  /** The others of the account now. */
  keep(computers: string[]): void {
    for (const { told } of [...this.#open]) if (!computers.includes(told.computer)) this.end(told.id);
  }

  stop(): void {
    for (const id of [...this.#all.keys()]) this.end(id);
  }

  #ended(id: string): void {
    if (!this.#all.delete(id)) return;
    const before = this.#open.length;
    this.#open = this.#open.filter(({ told }) => told.id !== id);
    if (this.#open.length !== before) this.#options.onChange();
  }
}

/** The names that lead to this computer stay, as a page may be another one by each. */
function addressHere(url: string, port: number): string {
  const here = new URL(url);
  if (!/^(localhost|.+\.localhost|127\.0\.0\.1|\[::1\])$/.test(here.hostname)) here.hostname = "localhost";
  here.port = String(port);
  return here.href;
}

type Way = { tunnel: Tunnel; stream: Stream };

/** One port of another computer, at one of this one. */
class Away {
  told: Localhost;
  port = 0;
  readonly #there: number;
  readonly #options: Options;
  readonly #onEnd: () => void;
  #servers: Server[] = [];
  /** Until there is one, or after the last one broke, the next connection makes it. */
  #way: Promise<Way> | undefined;
  #failedAt = -Infinity;
  #idle: Timer | undefined;
  /** Until then the relay has enough to do. */
  #busyUntil = -Infinity;
  #isOver = false;

  private constructor(told: Localhost, there: number, options: Options, onEnd: () => void) {
    this.told = told;
    this.#there = there;
    this.#options = options;
    this.#onEnd = onEnd;
  }

  /** It is there once that computer has found something at its port. */
  static async begin(told: Localhost, there: number, options: Options, onEnd: () => void): Promise<Away> {
    const away = new Away(told, there, options, onEnd);
    try {
      await away.#reach();
      await away.#listen();
      return away;
    } catch (error) {
      away.end();
      throw error;
    }
  }

  async #listen(): Promise<void> {
    const { port, servers } = await listenNear(this.#there);
    this.port = port;
    this.told = { ...this.told, url: addressHere(this.told.url, port) };
    this.#servers = servers;
    for (const server of servers) {
      if (this.#isOver) server.close();
      else server.on("connection", (socket) => void this.#take(socket));
    }
    this.#count(0);
  }

  end(): void {
    if (this.#isOver) return;
    this.#isOver = true;
    clearTimeout(this.#idle);
    for (const server of this.#servers) server.close();
    this.#way?.then(
      ({ tunnel, stream }) => {
        tunnel.close();
        stream.close();
      },
      () => {},
    );
    this.#onEnd();
  }

  async #take(socket: Socket): Promise<void> {
    // It may go before there is a way.
    socket.on("error", () => {});
    try {
      if (!this.#way && Date.now() - this.#failedAt < AGAIN_MS) throw new Error("It has just failed");
      const { tunnel } = await this.#reach();
      if (!socket.destroyed) tunnel.carry(socket);
    } catch {
      socket.resetAndDestroy();
    }
  }

  #reach(): Promise<Way> {
    if (this.#way) return this.#way;
    const { promise, resolve, reject } = Promise.withResolvers<Way>();
    this.#way = promise;
    const stream = this.#options.open(this.told.computer);
    const tunnel = new Tunnel({
      send: (frame, mayWait) => stream.send(frame, false, mayWait),
      delay: (bytes) => this.#delay(bytes),
      onCount: (count) => this.#count(count),
      onOver: () => this.end(),
    });
    let isReady = false;
    const lost = (why: Error) => {
      clearTimeout(late);
      if (this.#way !== promise) return;
      this.#way = undefined;
      if (!isReady) this.#failedAt = Date.now();
      stream.close();
      tunnel.close();
      reject(why);
    };
    const late = setTimeout(() => lost(new Error("That computer does not answer")), REACH_MS);
    stream.onClose = () => lost(new Error("That computer cannot be reached"));
    stream.onMessage = (data) => {
      if (typeof data !== "string") return isReady ? tunnel.hear(data) : undefined;
      // What else it tells a page is not for this.
      if (isReady) return;
      const said = JSON.parse(data) as NodeMessage;
      if ("event" in said) {
        if (said.event !== "hello") return;
        if (speaksWith(said) && said.protocol >= LOCALHOSTS_SINCE)
          stream.send(JSON.stringify({ id: 1, method: "localhost/give", params: { port: this.#there } }));
        else lost(new Error("That computer has another version of Veynode, and one of the two has to be updated"));
      } else if ("error" in said) lost(new Error(said.error));
      else {
        clearTimeout(late);
        isReady = true;
        resolve({ tunnel, stream });
      }
    };
    return promise;
  }

  #count(count: number): void {
    clearTimeout(this.#idle);
    if (count === 0 && !this.#isOver) this.#idle = setTimeout(() => this.end(), IDLE_MS);
  }

  /** How long what has just gone keeps the relay busy, which has some time in hand after a pause. */
  #delay(bytes: number): number {
    if (this.#options.route(this.told.computer)?.by !== "relay") return 0;
    const now = performance.now();
    this.#busyUntil = Math.max(now - RELAY_AT_ONCE_MS, this.#busyUntil) + (bytes / RELAY_BYTES_PER_S) * 1000;
    return Math.max(0, this.#busyUntil - now);
  }
}

type Listening = { port: number; servers: Server[] };

/** Only programs on this computer get at it. The same port as there if it is free, or else one near it. */
async function listenNear(wanted: number): Promise<Listening> {
  for (let port = wanted; port <= Math.min(wanted + NEXT_PORTS, 65_535); port++) {
    // To listen may work all the same, where another program has the port on all addresses at once.
    const servers = (await isThere(port)) ? undefined : await listenAt(port);
    if (servers) return { port, servers };
  }
  for (let tries = 0; tries < NEXT_PORTS; tries++) {
    const [server] = (await listenAt(0, ["127.0.0.1"])) ?? [];
    if (!server) break;
    const { port } = server.address() as { port: number };
    const more = await listenAt(port, ["::1"]);
    if (more) return { port, servers: [server, ...more] };
    server.close();
  }
  throw new Error("No port is free on this computer");
}

/** Undefined: one of them is taken, or not for a program like this. */
async function listenAt(port: number, hosts = LOOPBACK): Promise<Server[] | undefined> {
  const servers: Server[] = [];
  for (const host of hosts) {
    const server = createServer({ allowHalfOpen: true });
    const { promise, resolve } = Promise.withResolvers<string | undefined>();
    server.once("error", (error: NodeJS.ErrnoException) => resolve(error.code ?? "unknown"));
    server.listen({ port, host }, () => resolve(undefined));
    const problem = await promise;
    if (problem === undefined) servers.push(server);
    // A computer without IPv6 has no such address, and nobody asks there.
    else if (host !== "::1" || !/^(EADDRNOTAVAIL|EAFNOSUPPORT)$/.test(problem)) {
      for (const one of servers) one.close();
      return undefined;
    }
  }
  return servers;
}
