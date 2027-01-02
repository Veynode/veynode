import {
  LOCKED,
  type Method,
  NEVER_CHANGES,
  type NodeMessage,
  packFrame,
  type Params,
  readFrame,
  putInIcons,
  putNewerIn,
  RelayEnd,
  type Results,
  speaksWith,
  type ToldIcons,
  untilPulse,
} from "@veynode/protocol"

/**
 * `outdated`: this page and the node speak different versions, and only of an update. `locked`: it wants its key, see
 * link-key.ts.
 */
export type LinkStatus = "connecting" | "online" | "offline" | "outdated" | "locked"
export type NodeEvent = Extract<NodeMessage, { event: string }>

/** It was not refused: there was no connection, or it went before the answer came. */
export class Disconnected extends Error {
  constructor(message = "Veynode is not connected") {
    super(message)
  }
}

/** Asks the node something, and sends it bytes on a channel, as what is made of a link is given it. */
export type Request = <M extends Method>(method: M, params: Params<M>) => Promise<Results[M]>
export type Send = (channel: number, payload: Uint8Array) => void

const FIRST_RETRY_MS = 500
const LAST_RETRY_MS = 10_000
/** The relay is there, and says that the computer is off. */
const LAST_RETRY_OFF_MS = 30_000
/** After so long, and then with the pulses of the connections: the radio of a phone is up then anyway. */
const BEFORE_PULSE_MS = 15_000

/** Nobody sees the page: another tab is in front, or its window is minimised. */
export const isHidden = (): boolean => typeof document !== "undefined" && document.visibilityState === "hidden"

/** What it needs of a WebSocket. */
export type LinkSocket = Pick<WebSocket, "binaryType" | "onmessage" | "onclose"> & {
  send(data: string | Uint8Array<ArrayBuffer>): void
  close(): void
  /** The person does not want to wait any more for one that is still being made. */
  giveUp?: () => void
}

/** One whose other end is played by this page. Who plays it sets `send` and `close`, which do nothing until then. */
export class PageSocket implements LinkSocket {
  binaryType: BinaryType = "arraybuffer"
  onmessage: LinkSocket["onmessage"] = null
  onclose: LinkSocket["onclose"] = null
  isClosed = false
  send = (_data: string | Uint8Array<ArrayBuffer>): void => {}
  close = (): void => void (this.isClosed = true)
  giveUp = (): void => {}

  hear(data: string | Uint8Array): void {
    this.onmessage?.call(this as never, new MessageEvent("message", { data }))
  }
  /** `code`: 1006 is what a browser says of a connection that went without a word. */
  lose(code = 1006): void {
    this.onclose?.call(this as never, new CloseEvent("close", { code }))
  }
}

type Waiting = { resolve: (result: never) => void; reject: (error: Error) => void }

/** The connection to the node: it comes back by itself, and starts every time with a `hello`. */
export class Link {
  status: LinkStatus = "connecting"
  /** Nobody is there to answer: it does not try until it is told otherwise. */
  away = false
  #socket: LinkSocket | undefined
  #waiting = new Map<number, Waiting>()
  #lastId = 0
  #retry = FIRST_RETRY_MS
  #icons: ToldIcons = new Map()
  #again: ReturnType<typeof setTimeout> | undefined

  constructor(
    private readonly connect: () => LinkSocket,
    private readonly on: {
      status: () => void
      event: (event: NodeEvent) => void
      channel: (channel: number, payload: Uint8Array) => void
    },
  ) {}

  start(): void {
    if (this.away) return this.#become("offline")
    const socket = this.connect()
    this.#socket = socket
    socket.binaryType = "arraybuffer"
    socket.onmessage = ({ data }: MessageEvent<string | ArrayBuffer | Uint8Array>) => {
      if (typeof data === "string") return this.#hear(JSON.parse(data) as NodeMessage)
      const { channel, payload } = readFrame(data instanceof Uint8Array ? data : new Uint8Array(data))
      this.on.channel(channel, payload)
    }
    // A socket that could not open closes too.
    socket.onclose = ({ code }) => {
      try {
        this.#lose(code === LOCKED ? "locked" : "offline")
      } finally {
        // Also when somebody who hears of it fails.
        this.#later(code)
      }
    }
  }

  #later(code: number): void {
    if (this.away) return
    const isOff = code === RelayEnd.off
    const isSeldom = isOff && this.#retry === LAST_RETRY_OFF_MS
    const wait = isSeldom ? BEFORE_PULSE_MS + untilPulse() : this.#retry
    this.#again = setTimeout(() => {
      // By now it did not only start again for an update. A page that is seen again is told to hurry (node.ts).
      if (isSeldom && isHidden()) return
      this.start()
    }, wait)
    this.#retry = Math.min(this.#retry * 2, isOff ? LAST_RETRY_OFF_MS : LAST_RETRY_MS)
  }

  /** Tries again now, if it waits for that. `isAsked`: also if it is trying already. */
  hurry(isAsked = false): void {
    if (isAsked) this.#socket?.giveUp?.()
    if (this.#socket) return
    clearTimeout(this.#again)
    this.#retry = FIRST_RETRY_MS
    this.start()
  }

  /** Ends it for good. */
  stop(): void {
    clearTimeout(this.#again)
    const socket = this.#socket
    if (socket) {
      socket.onmessage = null
      socket.onclose = null
      socket.close()
    }
    this.#lose("offline")
  }

  request<M extends Method>(method: M, params: Params<M>): Promise<Results[M]> {
    const socket = this.#socket
    if (!socket || !this.#understands(method)) return Promise.reject(new Disconnected())
    const id = ++this.#lastId
    return new Promise((resolve, reject) => {
      this.#waiting.set(id, { resolve, reject })
      socket.send(JSON.stringify({ id, method, params }))
    })
  }

  /** Without a connection it goes nowhere. */
  send(channel: number, payload: Uint8Array): void {
    if (this.status === "online") this.#socket?.send(packFrame(channel, payload))
  }

  /** Whether the two of them mean the same by it. */
  #understands(name: string): boolean {
    return this.status === "online" || (this.status === "outdated" && NEVER_CHANGES.has(name))
  }

  #hear(message: NodeMessage): void {
    if ("event" in message) {
      if (message.event === "hello") {
        this.#retry = FIRST_RETRY_MS
        this.#icons = new Map()
        this.status = speaksWith(message) ? "online" : "outdated"
      }
      if (this.status === "online") {
        const has = message.event === "state" ? message.state : message.event === "hello" ? message.global : message
        if (has && "bench" in has && has.bench) has.bench = putNewerIn(putInIcons(has.bench, this.#icons))
      }
      if (this.#understands(message.event)) this.on.event(message)
      if (message.event === "hello" && this.status === "outdated") this.on.status()
      return
    }
    const waiting = this.#waiting.get(message.id)
    this.#waiting.delete(message.id)
    if ("error" in message) waiting?.reject(new Error(message.error))
    else waiting?.resolve(message.result as never)
  }

  #lose(status: LinkStatus): void {
    this.#socket = undefined
    for (const { reject } of this.#waiting.values()) reject(new Disconnected("The connection was lost"))
    this.#waiting.clear()
    this.#become(status)
  }

  #become(status: LinkStatus): void {
    this.status = status
    this.on.status()
  }
}
