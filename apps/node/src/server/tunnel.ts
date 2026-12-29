import type { Socket } from "node:net";

/** `[u32 connection][u8 kind][payload]` */
const HEAD = 5;
/** `had`: so many bytes more (u32) have been taken. `over`: there is nobody at the other end's port any more. */
const Kind = { open: 0, data: 1, end: 2, reset: 3, had: 4, over: 5 } as const;

/** With its head a piece is one message of a relay, which cuts a longer one into smaller ones. */
const PIECE = 60 * 1024;
/** So much of one connection may be on its way, and of all together some times that of `MOST_OF_ALL` at the most. */
const MOST_OF_ONE = 1024 * 1024;
const LEAST_OF_ONE = 128 * 1024;
const MOST_OF_ALL = 32 * 1024 * 1024;
/** The other end hears of what was taken after so much: less than `LEAST_OF_ONE`, or both would wait. */
const TELL = 64 * 1024;
const MOST_CONNECTIONS = 256;
/**
 * A browser keeps its half of a connection that the server has closed, until it wants to use it again. The server itself
 * would not wait for that, but cannot be told from one that only has nothing more to say.
 */
const LINGER_MS = 60_000;

type Carried = {
  /** Undefined until it is connected here. */
  socket?: Socket;
  /** What came before that. */
  early: Uint8Array[];
  /** What was sent and not taken yet. */
  ahead: number;
  /** What was taken here and not told yet. */
  taken: number;
  /** Until it may read on, for `delay`. */
  isHeld: boolean;
  hasEnded: boolean;
  otherHasEnded: boolean;
  lingers?: Timer;
};

type Options = {
  /** `mayWait`: a moment, to go along with the next. */
  send: (frame: Uint8Array, mayWait: boolean) => void;
  /** To where the connections of the other end lead. Undefined: it may open none. */
  connect?: () => Promise<Socket>;
  /** For so many ms nothing more should go after these bytes, either way. */
  delay?: (bytes: number) => number;
  /** So many connections there are now. */
  onCount?: (count: number) => void;
  onOver?: () => void;
};

/**
 * TCP connections inside one stream between two computers. A connection to another computer ends as a whole when too much
 * waits in it, with the desktop and the chats. So each of these sends only a little ahead of what the other end has got
 * rid of, and reads no more until then: a program that takes it slowly holds up the one that sends, as it would without
 * all this in between.
 */
export class Tunnel {
  readonly #options: Options;
  readonly #all = new Map<number, Carried>();
  #last = 0;
  #isClosed = false;

  constructor(options: Options) {
    this.#options = options;
  }

  get count(): number {
    return this.#all.size;
  }

  /** Whether one of those it was connected to here has not ended yet. */
  get isAnswered(): boolean {
    return [...this.#all.values()].some(({ socket, hasEnded }) => socket !== undefined && !hasEnded);
  }

  /** Takes a connection that somebody made here to the other end. */
  carry(socket: Socket): void {
    if (this.#isClosed || this.#all.size >= MOST_CONNECTIONS) return void socket.resetAndDestroy();
    const id = ++this.#last;
    const one = this.#add(id);
    this.#say(id, Kind.open);
    this.#join(id, one, socket);
  }

  /** What the other end sent. */
  hear(frame: Uint8Array): void {
    if (this.#isClosed || frame.length < HEAD) return;
    const view = new DataView(frame.buffer, frame.byteOffset, frame.byteLength);
    const id = view.getUint32(0);
    const kind = view.getUint8(4);
    if (kind === Kind.over) return this.#options.onOver?.();
    if (kind === Kind.open) return this.#open(id);
    // One that was reset here a moment ago still gets some.
    const one = this.#all.get(id);
    if (!one) return;
    switch (kind) {
      case Kind.data:
        return this.#give(id, one, frame.subarray(HEAD));
      case Kind.end:
        one.otherHasEnded = true;
        one.socket?.end();
        return;
      case Kind.reset:
        this.#drop(id);
        one.socket?.resetAndDestroy();
        return;
      case Kind.had:
        if (frame.length < HEAD + 4) return;
        one.ahead = Math.max(0, one.ahead - view.getUint32(HEAD));
        return this.#flow(one);
    }
  }

  /** Says that nobody is at the port here any more. */
  over(): void {
    this.#say(0, Kind.over);
  }

  /** The way to the other end is gone, or not wanted any more. */
  close(): void {
    if (this.#isClosed) return;
    this.#isClosed = true;
    for (const { socket, lingers } of this.#all.values()) {
      clearTimeout(lingers);
      socket?.resetAndDestroy();
    }
    this.#all.clear();
    this.#options.onCount?.(0);
  }

  #add(id: number): Carried {
    const one: Carried = { early: [], ahead: 0, taken: 0, isHeld: false, hasEnded: false, otherHasEnded: false };
    this.#all.set(id, one);
    this.#options.onCount?.(this.#all.size);
    return one;
  }

  #drop(id: number): void {
    clearTimeout(this.#all.get(id)?.lingers);
    if (this.#all.delete(id)) this.#options.onCount?.(this.#all.size);
  }

  #open(id: number): void {
    const { connect } = this.#options;
    if (!connect || this.#all.has(id)) return;
    if (this.#all.size >= MOST_CONNECTIONS) return this.#say(id, Kind.reset);
    const one = this.#add(id);
    connect().then(
      (socket) => {
        if (this.#all.get(id) !== one) return void socket.resetAndDestroy();
        this.#join(id, one, socket);
        for (const bytes of one.early.splice(0)) this.#give(id, one, bytes);
        if (one.otherHasEnded) socket.end();
      },
      () => {
        if (this.#all.get(id) !== one) return;
        this.#drop(id);
        this.#say(id, Kind.reset);
      },
    );
  }

  #join(id: number, one: Carried, socket: Socket): void {
    one.socket = socket;
    socket.setNoDelay(true);
    socket.on("data", (bytes: Uint8Array) => {
      for (let at = 0; at < bytes.length; at += PIECE) this.#say(id, Kind.data, bytes.subarray(at, at + PIECE));
      one.ahead += bytes.length;
      const ms = this.#options.delay?.(bytes.length) ?? 0;
      if (ms > 0) {
        one.isHeld = true;
        setTimeout(() => {
          one.isHeld = false;
          this.#flow(one);
        }, ms);
      }
      this.#flow(one);
    });
    socket.on("end", () => {
      one.hasEnded = true;
      if (this.#all.get(id) !== one) return;
      this.#say(id, Kind.end);
      this.#linger(id, one);
    });
    // "close" comes after it.
    socket.on("error", () => {});
    socket.on("close", () => {
      if (this.#all.get(id) !== one) return;
      this.#drop(id);
      if (!one.hasEnded || !one.otherHasEnded) this.#say(id, Kind.reset);
    });
  }

  /** Gives up one whose server has ended, once nothing comes for that any more. */
  #linger(id: number, one: Carried): void {
    if (!this.#options.connect || !one.hasEnded) return;
    clearTimeout(one.lingers);
    one.lingers = setTimeout(() => {
      this.#drop(id);
      this.#say(id, Kind.reset);
      one.socket?.resetAndDestroy();
    }, LINGER_MS);
  }

  /** Reads on, or not. */
  #flow({ socket, ahead, isHeld }: Carried): void {
    if (!socket || socket.destroyed) return;
    const most = Math.max(LEAST_OF_ONE, Math.min(MOST_OF_ONE, MOST_OF_ALL / this.#all.size));
    const waits = isHeld || ahead >= most;
    if (waits !== socket.isPaused()) {
      if (waits) socket.pause();
      else socket.resume();
    }
  }

  #give(id: number, one: Carried, bytes: Uint8Array): void {
    if (!one.socket) return void one.early.push(bytes);
    this.#linger(id, one);
    one.socket.write(bytes, (error) => {
      if (error) return;
      const ms = this.#options.delay?.(bytes.length) ?? 0;
      if (ms > 0) setTimeout(() => this.#took(id, one, bytes.length), ms);
      else this.#took(id, one, bytes.length);
    });
  }

  #took(id: number, one: Carried, bytes: number): void {
    one.taken += bytes;
    if (one.taken < TELL || this.#all.get(id) !== one) return;
    const payload = new Uint8Array(4);
    new DataView(payload.buffer).setUint32(0, one.taken);
    one.taken = 0;
    this.#say(id, Kind.had, payload);
  }

  #say(id: number, kind: number, payload: Uint8Array = new Uint8Array()): void {
    if (this.#isClosed) return;
    const frame = new Uint8Array(HEAD + payload.length);
    const view = new DataView(frame.buffer);
    view.setUint32(0, id);
    view.setUint8(4, kind);
    frame.set(payload, HEAD);
    this.#options.send(frame, kind === Kind.had);
  }
}
