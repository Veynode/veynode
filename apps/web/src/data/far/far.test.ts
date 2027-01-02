import { afterAll, afterEach, beforeAll, beforeEach, expect, jest, setSystemTime, test } from "bun:test"
import { Connection, type Identity, relayed, type SignedIn, type Stream } from "@veynode/link"
import { defaultConfig, type Directory, PROTOCOL_VERSION, RELAY, RelayEnd, type Session } from "@veynode/protocol"

import { Link, PageSocket } from "../link"
import { NodeStore } from "../node"
import { Nodes } from "../nodes"
import { sockets } from "../stuck"
import { unread } from "../unread"
import { NEW_CHAT, unsent } from "../unsent"
import { browserName } from "./browser-name"

const { subtle } = crypto
/** So much of it goes on. */
let signing = 0
const signs = ["generateKey", "importKey", "exportKey", "sign", "verify", "deriveBits", "deriveKey", "digest"] as const
const seals = ["encrypt", "decrypt"] as const
const textOf = (bytes: ArrayBuffer | Uint8Array<ArrayBuffer>) =>
  Buffer.from(bytes instanceof Uint8Array ? bytes.buffer : bytes).toString("base64url")

async function createIdentity(): Promise<Identity> {
  const { publicKey, privateKey } = (await subtle.generateKey("Ed25519", false, ["sign", "verify"])) as CryptoKeyPair
  return { publicKey: textOf(await subtle.exportKey("raw", publicKey)), privateKey }
}

/** A computer at the other end of the relay, with the real connection. */
class Computer {
  isOn = true
  /** So long the gateway waits for it. */
  answersAfter = 0
  /** Its calls that are open, each with the socket of the browser. */
  calls = new Map<RelaySocket, Connection>()
  /** What each page said as it came. */
  came: string[] = []

  constructor(
    readonly name: string,
    readonly identity: Identity,
    readonly sessions: string[] = [],
  ) {}
  get id() {
    return this.identity.publicKey
  }

  take(socket: RelaySocket): void {
    const over = relayed({ send: (data) => queueMicrotask(() => socket.hear(data)), close: () => socket.end() })
    const connection = Connection.answer(
      over.wire,
      this.identity,
      { name: this.name, addresses: [] },
      {
        ready: () => true,
        stream: (stream, why) => {
          this.came.push(why)
          this.#serve(stream)
        },
        closed: () => this.calls.delete(socket),
      },
      (from) => from === kept.now().signedIn?.identity.publicKey,
    )
    this.calls.set(socket, connection)
    socket.other = (data) => {
      for (const heard of over.hear(data)) void connection.hear(heard)
    }
    socket.onOver = () => connection.ended()
  }

  goOff(): void {
    this.isOn = false
    for (const socket of this.calls.keys()) socket.end(RelayEnd.over)
  }

  #serve(stream: Stream): void {
    const sessions = this.sessions.map((id): Session => ({
      id,
      agent: "claude",
      cwd: "/",
      title: id,
      status: "idle",
      createdAt: 1,
      updatedAt: 1,
    }))
    const known = { protocol: PROTOCOL_VERSION, oldest: PROTOCOL_VERSION, toldAs: "run.1" }
    const hello = { event: "hello", ...known, agents: [], sessions }
    const rest = { folderIcons: {}, servers: [], config: defaultConfig, computerUse: null }
    stream.onMessage = (data) => typeof data !== "string" && stream.send(data)
    stream.send(JSON.stringify({ ...hello, ...rest, name: this.name, hasDesktop: true, computers: [] }))
  }
}

const computers = new Map<string, Computer>()
/** What the gateway knows. */
let isSignedIn = false
/** So many calls there were, and to whom. */
let called = 0
const calledTo: string[] = []
/** None gets an answer, as after a phone has gone to another network. */
let hangs = false
/** Until then Safari keeps the place of one that was ended while it was being made. One made meanwhile never leaves it. */
let placeUntil = 0

/** The browser's end of a call through the relay. */
class RelaySocket {
  binaryType = ""
  readyState = 0
  onopen = () => {}
  onmessage = (_event: { data: string | ArrayBuffer }) => {}
  onclose = (_event: { code: number }) => {}
  other = (_data: string | Uint8Array): void => {}
  onOver = () => {}
  #isOver = false

  constructor(url: string) {
    called++
    const to = new URL(url).searchParams.get("to") ?? ""
    calledTo.push(to)
    const computer = computers.get(to)
    if (hangs || Date.now() < placeUntil) return
    const answer = () => {
      if (this.#isOver) return
      if (!isSignedIn) return this.end(RelayEnd.signedOut)
      if (!computer?.isOn) return this.end(RelayEnd.off)
      computer.take(this)
      this.readyState = 1
      this.onopen()
    }
    if (computer?.answersAfter) setTimeout(answer, computer.answersAfter)
    else queueMicrotask(answer)
  }
  send(data: string | Uint8Array) {
    queueMicrotask(() => this.#isOver || this.other(data))
  }
  hear(data: string | Uint8Array) {
    if (!this.#isOver) this.onmessage({ data: typeof data === "string" ? data : data.slice().buffer })
  }
  close() {
    this.end(1000)
  }
  end(code = 1006) {
    if (this.#isOver) return
    this.#isOver = true
    if (this.readyState === 0 && code === 1000) placeUntil = Date.now() + 5300
    this.readyState = 3
    this.onOver()
    queueMicrotask(() => this.onclose({ code }))
  }
}

/** The gateway cannot be asked, but it says when this browser is signed out, and that it is there. */
const gateway = async (url?: unknown) => {
  if (String(url).endsWith(RELAY) && !hangs) return new Response(null, { status: 404 })
  if (isSignedIn) throw new TypeError("There is no network")
  return Response.json({ error: "You are signed out" }, { status: 401 })
}

/** As much of IndexedDB as idb-keyval takes, with one store in each database. */
const stored = new Map<string, unknown>()
const spare = new Map<string, unknown>()
/** The one that a tab holds which was stopped in the middle: it can be opened, and then says nothing. */
let held: Map<string, unknown> | undefined
/** So many times it cannot be opened, as on an iPhone that has just started the app. */
let failures = 0
const answered = <T>(result: T) => {
  const request = { result, onsuccess: () => {}, oncomplete: () => {} }
  queueMicrotask(() => {
    request.onsuccess()
    request.oncomplete()
  })
  return request
}
const silent = () => ({ result: undefined, onsuccess: () => {}, oncomplete: () => {} })
const indexedDB = {
  open: (name: string) => {
    const records = name === "veynode-next" ? stored : name === "veynode-next-spare" ? spare : new Map()
    if (failures > 0) {
      failures--
      throw new DOMException("Connection to Indexed Database server lost", "UnknownError")
    }
    return answered({
      transaction: () => ({
        objectStore: () => ({
          get transaction() {
            return records === held ? silent() : answered(undefined)
          },
          get: (key: string) => (records === held ? silent() : answered(structuredClone(records.get(key)))),
          put: (value: unknown, key: string) => records.set(key, structuredClone(value)),
        }),
      }),
    })
  },
}

const names = ["location", "localStorage", "indexedDB", "WebSocket", "fetch", "document"] as const
const before = names.map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)] as const)
const put = (name: (typeof names)[number], value: unknown) =>
  Object.defineProperty(globalThis, name, { value, configurable: true, writable: true })

let far: typeof import("./own-node") & typeof import("./far-socket")
let kept: typeof import("./kept").kept
beforeAll(async () => {
  for (const name of [...signs, ...seals]) {
    const does = subtle[name].bind(subtle) as (...of: unknown[]) => Promise<unknown>
    const counted = (...of: unknown[]) => {
      signing++
      return does(...of).finally(() => signing--)
    }
    Object.defineProperty(subtle, name, { value: counted, configurable: true })
  }
  put("location", { origin: "http://localhost", hostname: "localhost" })
  put("WebSocket", RelaySocket)
  put("fetch", gateway)
  put("indexedDB", indexedDB)
  Object.assign(globalThis, { GestureEvent: Event })
  put("document", { visibilityState: "visible", querySelector: () => null })
  // They read the address of the page as they are loaded.
  far = { ...(await import("./own-node")), ...(await import("./far-socket")) }
  kept = (await import("./kept")).kept
})
afterAll(() => {
  for (const name of [...signs, ...seals]) Reflect.deleteProperty(subtle, name)
  Reflect.deleteProperty(globalThis, "GestureEvent")
  for (const [name, was] of before)
    if (was) Object.defineProperty(globalThis, name, was)
    else Reflect.deleteProperty(globalThis, name)
})
beforeEach(() => {
  const saved = new Map<string, string>()
  put("localStorage", {
    getItem: (key: string) => saved.get(key) ?? null,
    setItem(key: string, text: string) {
      saved.set(key, text)
      Object.defineProperty(this, key, { value: text, enumerable: true, configurable: true })
    },
    removeItem(key: string) {
      saved.delete(key)
      Reflect.deleteProperty(this, key)
    },
  })
})
afterEach(() => {
  // They would call the computers of the next test too, and clear what is written there.
  for (const { own, nodes } of opened.splice(0))
    for (const node of [own, ...nodes.view().places.map((one) => one.node)]) node.end()
  setSystemTime()
  kept.setSignedIn(undefined)
  computers.clear()
  isSignedIn = false
  hangs = false
  placeUntil = 0
})

const until = async (is: () => boolean) => {
  while (!is()) await new Promise((resolve) => setImmediate(resolve))
}

/** What has begun goes on, also what is signed: that takes real time, and more of it on a busy computer. */
const worked = async () => {
  for (let i = 0; i < 6; i++) {
    await new Promise((resolve) => setImmediate(resolve))
    if (signing > 0) i = 0
  }
}
/** So long after it on the fake clock, with what comes of that. */
const later = async (ms: number) => {
  await worked()
  jest.advanceTimersByTime(ms)
  await worked()
}
/** By then Safari has let go of one that was ended, and the next one is made. */
const PLACE_MS = 6000

/** Until so many calls were made. Where the gateway is silent it is asked first, for a while. */
const made = async (calls: number) => {
  await worked()
  for (let i = 0; i < 60 && called < calls; i++) await later(1000)
  expect(called).toBe(calls)
}

/** Until it is so. Once a computer has taken the call, what they agree on takes real time, and no more of the other. */
const comes = async (is: () => boolean) => {
  const isTaken = () => [...computers.values()].some(({ calls }) => calls.size > 0)
  for (let i = 0; i < 60 && !is() && !isTaken(); i++) await later(1000)
  await until(is)
}

/** Until all calls that were ended have forgotten what they waited for, which the next test would else wait for. */
const realTimers = async () => {
  hangs = false
  for (let i = 0; i < 50; i++) await later(1000)
  jest.useRealTimers()
}

const settled = async () => {
  for (let i = 0; i < 20; i++) await Promise.resolve()
}

async function computer(name: string, sessions?: string[]): Promise<Computer> {
  const made = new Computer(name, await createIdentity(), sessions)
  computers.set(made.id, made)
  return made
}

/** The pages of this test. */
const opened: { own: NodeStore; nodes: Nodes }[] = []
/** A page that was just loaded. */
function open() {
  const played = (play: (socket: PageSocket, since?: string) => void) => (since?: string) => {
    const socket = new PageSocket()
    // As the first script does it, which loads this.
    queueMicrotask(() => play(socket, since))
    return socket
  }
  const own = new NodeStore(played(far.playOwn))
  const nodes = new Nodes(
    own,
    (id, chats) =>
      new NodeStore(
        played((socket, since) => far.playFar(socket, id, undefined, since)),
        chats,
      ),
    undefined,
  )
  nodes.subscribe(() => {})
  const page = { own, nodes }
  opened.push(page)
  return page
}
/** What a sign-in leaves, with these computers in the account. That itself is tested in packages/link. */
async function signInWith(...mine: Computer[]): Promise<SignedIn> {
  const usages: KeyUsage[] = ["encrypt", "decrypt"]
  const [wrap, names] = await Promise.all(
    [0, 1].map(async () => await subtle.generateKey({ name: "AES-GCM", length: 256 }, false, usages)),
  )
  const seal = async (name: string) => {
    const iv = crypto.getRandomValues(new Uint8Array(12))
    const sealed = await subtle.encrypt({ name: "AES-GCM", iv }, names!, new TextEncoder().encode(name))
    return Buffer.concat([iv, new Uint8Array(sealed)]).toString("base64url")
  }
  const identity = await createIdentity()
  const certificateOf = (id: string, kind: "computer" | "browser") => ({
    claims: { account: "ann", id, kind, from: 0, until: Number.MAX_SAFE_INTEGER },
    signature: "",
  })
  const rest = { seen: 1, online: true }
  const devices = await Promise.all(
    mine.map(async ({ id, name }) => ({
      ...rest,
      certificate: certificateOf(id, "computer"),
      name: await seal(name),
    })),
  )
  const certificate = certificateOf(identity.publicKey, "browser")
  devices.push({ ...rest, certificate, name: await seal("Safari on iPhone") })
  const directory: Directory = { devices, removals: null, passkeys: [] }
  const signedIn = {
    ...{ gateway: "http://localhost", token: "t", account: "ann", email: "ann@example.com", root: "" },
    ...{ identity, certificate, directory, keys: { wrap: wrap!, names: names! } },
  }
  isSignedIn = true
  kept.setSignedIn(signedIn)
  return signedIn
}

test("a page of a gateway has the chats of the account's computers, also of one that is off", async () => {
  const [mac, mini] = [await computer("MacBook", ["a"]), await computer("Mac mini", ["b"])]
  const { own, nodes } = open()
  await until(() => own.view().status === "online")
  expect(nodes.view().places).toEqual([])
  await signInWith(mac, mini)
  await until(() => nodes.view().sessions.length === 2)
  expect(nodes.view().places.map(({ id, name }) => [id, name])).toEqual([
    [mac.id, "MacBook"],
    [mini.id, "Mac mini"],
  ])
  expect(nodes.of("b").id).toBe(mini.id)

  mini.goOff()
  await until(() => nodes.of("b").view.status === "offline")
  expect(nodes.view().sessions.map(({ id }) => id)).toEqual(["a", "b"])
  expect(own.view().computers).toHaveLength(2)

  // Loaded again, while that one is still off.
  const again = open().nodes
  await until(() => again.view().places[0]?.view.status === "online" && again.of("b").view.status === "offline")
  expect(again.view().sessions.map(({ id }) => id)).toEqual(["a", "b"])
})

test("what a terminal and a screen say goes through as bytes", async () => {
  const mac = await computer("MacBook")
  await signInWith()
  const socket = new PageSocket()
  const heard: [number, Uint8Array][] = []
  const channel = (at: number, payload: Uint8Array) => void heard.push([at, payload])
  const link = new Link(() => socket, { status: () => {}, event: () => {}, channel })
  link.start()
  far.playFar(socket, mac.id)
  await until(() => link.status === "online")
  link.send(7, new Uint8Array([1, 2, 3]))
  await until(() => heard.length > 0)
  expect(heard).toEqual([[7, new Uint8Array([1, 2, 3])]])
  link.stop()
  await until(() => mac.calls.size === 0)
})

test("a page that is seen again dials anew, unless it heard its computer a moment ago", async () => {
  const mac = await computer("MacBook")
  await signInWith(mac)
  const { nodes } = open()
  const status = () => nodes.view().places[0]?.view.status
  await until(() => status() === "online")
  const back = (after: number) => {
    setSystemTime(Date.now() + after)
    dispatchEvent(new Event("visibilitychange"))
  }
  const first = called
  back(20_000)
  expect(status()).toBe("online")
  back(20_000)
  expect(status()).toBe("offline")
  nodes.view().places[0]!.node.hurry()
  await until(() => status() === "online")
  expect(called).toBe(first + 1)
  // The port of a node and the page are left empty.
  expect(mac.came).toEqual(["", "//run.1"])
})

test("a line that died without a word is found when the page is seen, has a network again or sends", async () => {
  const mac = await computer("MacBook")
  // No page of another test calls it.
  await signInWith()
  const connect = () => {
    const socket = new PageSocket()
    queueMicrotask(() => far.playFar(socket, mac.id))
    return socket
  }
  let isLost = false
  const status = () => void (isLost ||= link.status === "offline")
  const link: Link = new Link(connect, { status, event: () => {}, channel: () => {} })
  const isOnline = () => link.status === "online"
  link.start()
  const ways = {
    seen: () => dispatchEvent(new Event("visibilitychange")),
    network: () => dispatchEvent(new Event("online")),
    sends: () => link.send(7, new Uint8Array([1])),
  }
  await until(isOnline)
  jest.useFakeTimers()
  try {
    for (const act of Object.values(ways)) {
      // It has had this, and says so a moment later.
      const [socket] = mac.calls.keys()
      const { other } = socket!
      let had = 0
      socket!.other = (data) => {
        had++
        other(data)
      }
      act()
      await until(() => had > 0)
      jest.advanceTimersByTime(1000)
      await settled()
      jest.advanceTimersByTime(8000)
      expect(link.status).toBe("online")

      socket!.other = () => {}
      act()
      jest.advanceTimersByTime(7000)
      expect(link.status).toBe("online")
      jest.advanceTimersByTime(1500)
      expect(link.status).toBe("offline")
      link.hurry()
      await until(isOnline)
    }
    const goesQuiet = async (seconds: number) => {
      const [socket] = mac.calls.keys()
      Object.assign(socket!, { other: () => {}, hear: () => {} })
      for (let i = 0; i < seconds; i++) await later(1000)
    }
    Object.assign(document, { visibilityState: "hidden" })
    dispatchEvent(new Event("visibilitychange"))
    await goesQuiet(20)
    expect(link.status).toBe("online")
    Object.assign(document, { visibilityState: "visible" })
    dispatchEvent(new Event("visibilitychange"))
    for (let i = 0; i < 10 && isOnline(); i++) await later(1000)
    link.hurry()
    await until(isOnline)
    // What the person does asks at once.
    await goesQuiet(12)
    expect(link.status).toBe("online")
    dispatchEvent(new Event("pointerdown"))
    jest.advanceTimersByTime(7000)
    expect(link.status).toBe("online")
    jest.advanceTimersByTime(1500)
    expect(link.status).toBe("offline")
    link.hurry()
    await until(isOnline)
    // Nobody does anything: nothing is asked before a pulse is missing, and then at once.
    isLost = false
    await goesQuiet(24)
    expect(isLost).toBe(false)
    for (let i = 0; i < 4; i++) await later(1000)
    // It may be back by now.
    expect(isLost).toBe(true)
  } finally {
    Object.assign(document, { visibilityState: "visible" })
    link.stop()
    await realTimers()
  }
})

test("a call that hangs since the network before is made anew once the page has a network or the person asks", async () => {
  const mac = await computer("MacBook")
  await signInWith()
  const socketOf = () => {
    const socket = new PageSocket()
    queueMicrotask(() => far.playFar(socket, mac.id))
    return socket
  }
  const link = new Link(socketOf, { status: () => {}, event: () => {}, channel: () => {} })
  // As node.ts does, which listens before any call is made.
  const back = () => link.hurry()
  addEventListener("online", back)
  jest.useFakeTimers()
  try {
    for (const [isAsked, act] of [
      [false, () => dispatchEvent(new Event("online"))],
      [true, () => link.hurry(true)],
    ] as const) {
      hangs = true
      const first = called
      link.start()
      await made(first + 1)
      // A slow one goes on for a while.
      await later(2000)
      act()
      hangs = false
      // A network is told of once, and the one that hangs all the same is looked at again.
      await later(isAsked ? 2000 : 3000)
      if (isAsked) act()
      await later(1000)
      await later(PLACE_MS)
      await made(first + 2)
      await until(() => link.status === "online")
      link.stop()
    }
  } finally {
    removeEventListener("online", back)
    link.stop()
    await realTimers()
  }
})

test("calls wait for each other, and the time of each begins with its turn", async () => {
  const [one, other] = [await computer("MacBook"), await computer("iMac")]
  await signInWith()
  const socketOf = ({ id }: Computer) => {
    const socket = new PageSocket()
    const is = { ended: false, there: false }
    socket.onclose = () => void (is.ended = true)
    socket.onmessage = () => void (is.there = true)
    far.playFar(socket, id)
    return { socket, is }
  }
  jest.useFakeTimers()
  try {
    hangs = true
    const first = called
    const [slow, left, next] = [socketOf(one), socketOf(other), socketOf(other)]
    await made(first + 1)
    // It is ended while it waits, which lets nobody past the first.
    left.socket.close()
    await new Promise((resolve) => setImmediate(resolve))
    expect(called).toBe(first + 1)
    await later(20_000)
    expect([slow.is.ended, next.is.ended]).toEqual([true, false])
    await made(first + 2)
    await later(15_000)
    expect(next.is.ended).toBe(false)
    next.socket.close()
    hangs = false
    const last = socketOf(one)
    await later(PLACE_MS)
    await until(() => last.is.there)
    last.socket.close()
  } finally {
    await realTimers()
  }
})

test("the computer that the person asks for is called next, and one that hangs does not hold it up", async () => {
  const [one, other, asked] = [await computer("MacBook"), await computer("iMac"), await computer("Mac mini")]
  await signInWith()
  const linkTo = ({ id }: Computer) => {
    const socketOf = () => {
      const socket = new PageSocket()
      // Its code is loaded first.
      setImmediate(() => far.playFar(socket, id))
      return socket
    }
    return new Link(socketOf, { status: () => {}, event: () => {}, channel: () => {} })
  }
  const links = [linkTo(one), linkTo(other), linkTo(asked)]
  jest.useFakeTimers()
  try {
    hangs = true
    const first = called
    for (const link of links) link.start()
    await made(first + 1)
    await later(4000)
    links[2]!.hurry(true)
    await made(first + 2)
    expect(links.map(({ status }) => status)).toEqual(["offline", "connecting", "connecting"])
    // Now it hangs itself. Asked for again it lets the one that it went before have its turn, whoever is asked for.
    await later(7000)
    hangs = false
    links[2]!.hurry(true)
    await later(PLACE_MS)
    await until(() => links[2]!.status === "online")
    expect(calledTo.slice(first, first + 4)).toEqual([one.id, asked.id, other.id, asked.id])
  } finally {
    for (const link of links) link.stop()
    await realTimers()
  }
})

test("a page that is loaded again while a call hangs waits until Safari has let go of that", async () => {
  const mac = await computer("MacBook")
  await signInWith()
  const saved = new Map<string, string>()
  const getItem = (key: string) => saved.get(key) ?? null
  Object.assign(globalThis, {
    sessionStorage: { getItem, setItem: (key: string, text: string) => saved.set(key, text) },
  })
  const socket = new PageSocket()
  jest.useFakeTimers()
  try {
    hangs = true
    const first = called
    far.playFar(socket, mac.id)
    await later(PLACE_MS)
    await made(first + 1)
    dispatchEvent(new Event("pagehide"))
    // The query makes it another module, as in a new page.
    const { call } = (await import(`${"./call"}?again`)) as typeof import("./call")
    const { end } = call(mac.id, { mayGoStraight: () => false, ready: () => {}, closed: () => {} })
    await later(PLACE_MS - 500)
    expect(called).toBe(first + 1)
    await later(500)
    // The new page doubts the network as the one before did.
    expect(called).toBe(first + 1)
    await made(first + 2)
    end()
  } finally {
    socket.close()
    Reflect.deleteProperty(globalThis, "sessionStorage")
    await realTimers()
  }
})

test("a call that hangs is made anew without a word from the browser, once the gateway answers a request", async () => {
  const mac = await computer("MacBook")
  await signInWith()
  let answersAfter: number | undefined
  put("fetch", async () => {
    if (answersAfter === undefined) throw new TypeError("There is no network")
    await new Promise((resolve) => setTimeout(resolve, answersAfter))
    return new Response(null, { status: 404 })
  })
  const link = new Link(
    () => {
      const socket = new PageSocket()
      queueMicrotask(() => far.playFar(socket, mac.id))
      return socket
    },
    { status: () => {}, event: () => {}, channel: () => {} },
  )
  jest.useFakeTimers()
  try {
    hangs = true
    const first = called
    link.start()
    // The test before may have ended one.
    await made(first + 1)
    // Without a network another one would get no further.
    for (let i = 0; i < 6; i++) await later(1000)
    expect(called).toBe(first + 1)
    hangs = false
    answersAfter = 100
    await made(first + 2)
    await until(() => link.status === "online")

    // Where the gateway answers at once, it may only wait for the computer, which takes a while.
    link.stop()
    mac.answersAfter = 9000
    link.start()
    await made(first + 3)
    for (let i = 0; i < 10; i++) await later(1000)
    await until(() => link.status === "online")
    expect(called).toBe(first + 3)
  } finally {
    link.stop()
    put("fetch", gateway)
    await realTimers()
  }
})

test("a computer that has just gone to sleep is waited for as long as the gateway does", async () => {
  const mac = await computer("MacBook")
  await signInWith()
  let reloads = 0
  sockets.onStuck(() => reloads++)
  mac.isOn = false
  // Ten seconds for the computer, and the way there and back.
  mac.answersAfter = 11_500
  const codes: (number | undefined)[] = []
  jest.useFakeTimers()
  try {
    for (let nth = 1; nth <= 3; nth++) {
      const socket = new PageSocket()
      socket.onclose = ({ code }) => void codes.push(code)
      far.playFar(socket, mac.id)
      for (let i = 0; i < 40 && codes.length < nth; i++) await later(1000)
    }
    expect(codes).toEqual([RelayEnd.off, RelayEnd.off, RelayEnd.off])
    expect(reloads).toBe(0)
  } finally {
    sockets.onStuck(() => {})
    await realTimers()
  }
})

test("after a line broke Safari makes no socket before the gateway answers a request", async () => {
  const mac = await computer("MacBook")
  await signInWith()
  let answers = true
  put("fetch", async () => {
    if (!answers) throw new TypeError("There is no network")
    return new Response(null, { status: 404 })
  })
  const connect = () => {
    const socket = new PageSocket()
    queueMicrotask(() => far.playFar(socket, mac.id))
    return socket
  }
  const link = new Link(connect, { status: () => {}, event: () => {}, channel: () => {} })
  jest.useFakeTimers()
  try {
    link.start()
    await comes(() => link.status === "online")
    const first = called
    answers = false
    for (const socket of mac.calls.keys()) socket.end()
    for (let i = 0; i < 3; i++) await later(1000)
    expect(called).toBe(first)
    // Nor while nobody looks: it would hang when they are back, and Safari keep its place for seconds after that.
    Object.assign(document, { visibilityState: "hidden" })
    for (let i = 0; i < 10; i++) await later(1000)
    expect(called).toBe(first)
    // Once they are back the network may take a moment too: what was waited before does not count.
    Object.assign(document, { visibilityState: "visible" })
    for (let i = 0; i < 3; i++) await later(1000)
    expect(called).toBe(first)
    answers = true
    for (let i = 0; i < 2; i++) await later(1000)
    await until(() => link.status === "online")
    expect(called).toBe(first + 1)
  } finally {
    Object.assign(document, { visibilityState: "visible" })
    link.stop()
    put("fetch", gateway)
    await realTimers()
  }
})

test("a page that nobody looks at comes back by itself after its line broke, as it tells of news", async () => {
  const mac = await computer("MacBook")
  await signInWith()
  const connect = () => {
    const socket = new PageSocket()
    queueMicrotask(() => far.playFar(socket, mac.id))
    return socket
  }
  const link = new Link(connect, { status: () => {}, event: () => {}, channel: () => {} })
  jest.useFakeTimers()
  try {
    link.start()
    await comes(() => link.status === "online")
    const first = called
    Object.assign(document, { visibilityState: "hidden" })
    for (const socket of mac.calls.keys()) socket.end()
    await made(first + 1)
    await until(() => link.status === "online")
  } finally {
    Object.assign(document, { visibilityState: "visible" })
    link.stop()
    await realTimers()
  }
})

test("where the signal is weak a request that takes long still tells that the gateway is there", async () => {
  const mac = await computer("MacBook")
  await signInWith()
  const { timeout } = AbortSignal
  // That one goes by the real clock.
  AbortSignal.timeout = (ms) => {
    const ends = new AbortController()
    setTimeout(() => ends.abort(), ms)
    return ends.signal
  }
  let isWeak = false
  put("fetch", (_url: unknown, { signal }: RequestInit) => {
    if (!isWeak) return gateway(RELAY)
    return new Promise((resolve, reject) => {
      setTimeout(() => resolve(new Response(null, { status: 404 })), 7000)
      signal!.addEventListener("abort", () => reject(signal!.reason))
    })
  })
  const connect = () => {
    const socket = new PageSocket()
    queueMicrotask(() => far.playFar(socket, mac.id))
    return socket
  }
  const link = new Link(connect, { status: () => {}, event: () => {}, channel: () => {} })
  jest.useFakeTimers()
  try {
    link.start()
    await comes(() => link.status === "online")
    isWeak = true
    // Else it tries a socket after a few seconds, whatever becomes of the requests.
    ;(await import("./account")).answered.at = 0
    const first = called
    for (const socket of mac.calls.keys()) socket.end()
    for (let i = 0; i < 10 && called === first; i++) await later(1000)
    expect(called).toBe(first + 1)
    await until(() => link.status === "online")
  } finally {
    AbortSignal.timeout = timeout
    link.stop()
    put("fetch", gateway)
    await realTimers()
  }
})

test("a socket that is only slow is not ended because the first request was slow too", async () => {
  const mac = await computer("MacBook")
  await signInWith()
  let cold = 0
  let isCold = true
  put("fetch", async () => {
    await new Promise((resolve) => setTimeout(resolve, isCold ? cold : 300))
    isCold = false
    return new Response(null, { status: 404 })
  })
  const connect = () => {
    const socket = new PageSocket()
    queueMicrotask(() => far.playFar(socket, mac.id))
    return socket
  }
  const link = new Link(connect, { status: () => {}, event: () => {}, channel: () => {} })
  jest.useFakeTimers()
  const getsThere = async () => {
    const first = called
    // In small steps, as it goes by how long a quick request takes.
    for (let i = 0; i < 400 && mac.calls.size === 0; i++) await later(100)
    await until(() => link.status === "online")
    expect(called).toBe(first + 1)
  }
  try {
    // One that is there at once, so that what other tests have waited for does not count.
    link.start()
    await comes(() => link.status === "online")
    link.stop()
    await until(() => mac.calls.size === 0)
    isCold = true
    // The computer wakes, while the first request takes a little.
    cold = 2200
    mac.answersAfter = 9000
    link.start()
    await getsThere()
    // The signal is weak: every connection takes long to make, and a socket was tried beside the requests.
    ;(await import("./account")).answered.at = Date.now()
    ;[cold, isCold, mac.answersAfter] = [7000, true, 7000]
    for (const socket of mac.calls.keys()) socket.end()
    await until(() => link.status === "offline" && mac.calls.size === 0)
    await getsThere()
  } finally {
    link.stop()
    put("fetch", gateway)
    await realTimers()
  }
})

test("a socket that hangs since the network before is ended soon, and the one after it has all its time", async () => {
  const mac = await computer("MacBook")
  await signInWith()
  let asked = 0
  // The first request hangs on the connection of that network too.
  put("fetch", async () => {
    await new Promise((resolve) => asked++ > 0 && setTimeout(resolve, 100))
    return new Response(null, { status: 404 })
  })
  const connect = () => {
    const socket = new PageSocket()
    queueMicrotask(() => far.playFar(socket, mac.id))
    return socket
  }
  const link = new Link(connect, { status: () => {}, event: () => {}, channel: () => {} })
  jest.useFakeTimers()
  try {
    // So that what other tests have waited for does not count.
    link.start()
    await comes(() => link.status === "online")
    link.stop()
    await until(() => mac.calls.size === 0)
    hangs = true
    const first = called
    link.start()
    await worked()
    expect(called).toBe(first + 1)
    for (let i = 0; i < 145 && called === first + 1; i++) await later(100)
    expect(called).toBe(first + 2)
    // That one only needs longer than a computer does as a rule, and has begun already.
    hangs = false
    link.stop()
    mac.answersAfter = 16_000
    await later(PLACE_MS)
    link.start()
    await made(first + 3)
    for (let i = 0; i < 19 && mac.calls.size === 0; i++) await later(1000)
    await until(() => link.status === "online")
    expect(called).toBe(first + 3)
  } finally {
    link.stop()
    put("fetch", gateway)
    await realTimers()
  }
})

test("who looks at the page again and again while no request is answered still gets a socket", async () => {
  const mac = await computer("MacBook")
  await signInWith()
  const connect = () => {
    const socket = new PageSocket()
    queueMicrotask(() => far.playFar(socket, mac.id))
    return socket
  }
  const link = new Link(connect, { status: () => {}, event: () => {}, channel: () => {} })
  jest.useFakeTimers()
  try {
    link.start()
    await comes(() => link.status === "online")
    put("fetch", () => new Promise(() => {}))
    ;(await import("./account")).answered.at = 0
    const first = called
    for (const socket of mac.calls.keys()) socket.end()
    for (let i = 0; i < 80 && called === first; i++) {
      Object.assign(document, { visibilityState: i % 20 === 19 ? "hidden" : "visible" })
      await later(1000)
    }
    expect(called).toBe(first + 1)
    await until(() => link.status === "online")
  } finally {
    Object.assign(document, { visibilityState: "visible" })
    link.stop()
    put("fetch", gateway)
    await realTimers()
  }
})

test("a page is loaded again only when its sockets get nowhere again and again, and the gateway answers", async () => {
  const mac = await computer("MacBook")
  await signInWith()
  let reloads = 0
  sockets.onStuck(() => reloads++)
  let answers = false
  put("fetch", async () => {
    if (!answers) throw new TypeError("There is no network")
    return new Response(null, { status: 404 })
  })
  /** So long each call hangs, and the next one follows. */
  const hang = async (seconds: number, meanwhile = () => {}) => {
    let isOver = true
    let socket: PageSocket | undefined
    for (let i = 0; i < seconds; i++) {
      if (isOver) {
        isOver = false
        socket = new PageSocket()
        socket.onclose = () => void (isOver = true)
        far.playFar(socket, mac.id)
      }
      await later(1000)
      meanwhile()
    }
    socket?.close()
  }
  const getThere = async () => {
    hangs = false
    const socket = new PageSocket()
    let isThere = false
    socket.onmessage = () => void (isThere = true)
    far.playFar(socket, mac.id)
    await comes(() => isThere)
    socket.close()
    hangs = true
  }
  jest.useFakeTimers()
  try {
    hangs = true
    await hang(60)
    // Without a network a new page would get no further.
    expect(reloads).toBe(0)
    answers = true
    // One that is only slow says nothing yet.
    await hang(15)
    expect(reloads).toBe(0)
    await hang(60)
    expect(reloads).toBeGreaterThan(0)
    // One is answered, and it counts anew.
    await getThere()
    reloads = 0
    await hang(15)
    expect(reloads).toBe(0)
    // Also with somebody who looks at the page meanwhile.
    await hang(60, () => dispatchEvent(new Event("visibilitychange")))
    expect(reloads).toBeGreaterThan(0)
    await getThere()
  } finally {
    sockets.onStuck(() => {})
    put("fetch", gateway)
    await realTimers()
  }
})

test("signed out, here or by another device, it knows no computer and keeps none of their chats", async () => {
  for (const leave of ["here", "elsewhere"]) {
    const mac = await computer("MacBook", ["a"])
    await signInWith(mac)
    const { own, nodes } = open()
    const isKept = () => Object.values(localStorage).some((text) => String(text).includes('"a"'))
    await until(isKept)
    isSignedIn = false
    if (leave === "here") await own.request("account/sign_out", {})
    // The relay says it first, and the gateway then.
    else for (const socket of mac.calls.keys()) socket.end(RelayEnd.signedOut)
    await until(() => own.view().computers.length === 0)
    expect(await own.request("account/read", {})).toBeNull()
    expect(nodes.view()).toEqual({ places: [], live: [], sessions: [] })
    expect(isKept()).toBe(false)
  }
})

test("what is kept here stays while nobody can read who is signed in", async () => {
  const left = async (isUnread: boolean) => {
    unread.is = isUnread
    localStorage.setItem("veynode-chats-mac", "{}")
    unsent.add(NEW_CHAT, "a draft")
    const { own } = open()
    await until(() => own.view().status === "online")
    unread.is = false
    const found = [localStorage.getItem("veynode-chats-mac"), unsent.of(NEW_CHAT).text]
    unsent.clear()
    return found
  }
  expect(await left(true)).toEqual(["{}", "a draft"])
  expect(await left(false)).toEqual([null, ""])
})

test("who signs in over somebody else finds nothing that they wrote", async () => {
  const signedIn = await signInWith(await computer("MacBook"))
  const { own, nodes } = open()
  await until(() => nodes.view().places[0]?.view.status === "online")
  unsent.add(NEW_CHAT, "from Ann")
  // The same account, in another sign-in.
  kept.setSignedIn({ ...signedIn, token: "new" })
  await until(() => own.view().computers.length === 1)
  expect(unsent.of(NEW_CHAT).text).toBe("from Ann")
  const theirs = await signInWith(await computer("Mac mini"))
  kept.setSignedIn({ ...theirs, account: "bob" })
  await until(() => nodes.view().places[0]?.name === "Mac mini")
  expect(unsent.of(NEW_CHAT).text).toBe("")
})

test("what was written before a start that could not read who is signed in is found only by who wrote it", async () => {
  const signedIn = await signInWith(await computer("MacBook"))
  await until(() => localStorage.getItem("veynode-signed-in") === "ann")
  const found = async (mark: string, account: string) => {
    kept.setSignedIn(undefined)
    await until(() => localStorage.getItem("veynode-signed-in") === null)
    unread.is = true
    localStorage.setItem("veynode-signed-in", mark)
    const { own } = open()
    await until(() => own.view().status === "online")
    unsent.add(NEW_CHAT, "from Ann")
    kept.giveUp()
    kept.setSignedIn({ ...signedIn, account })
    await until(() => own.view().computers.length === 1)
    const { text } = unsent.of(NEW_CHAT)
    unsent.clear()
    return text
  }
  expect(await found("ann", "ann")).toBe("from Ann")
  expect(await found("ann", "bob")).toBe("")
  // As an older version wrote it: nobody knows whose it is.
  expect(await found("1", "bob")).toBe("")
})

test("who signs out while the names of their computers are still being read leaves none of them here", async () => {
  const { own } = open()
  await until(() => own.view().status === "online")
  await signInWith(await computer("MacBook"))
  kept.setSignedIn(undefined)
  await worked()
  expect(own.view().computers).toEqual([])
})

test("a draft stays when it can be read after all who is signed in, with settings of their own", async () => {
  const signedIn = await signInWith(await computer("MacBook"))
  kept.setSignedIn(undefined)
  await until(() => localStorage.getItem("veynode-signed-in") === null)
  unread.is = true
  const { own } = open()
  await until(() => own.view().status === "online")
  unsent.add(NEW_CHAT, "a draft")
  localStorage.setItem("veynode-signed-in", "ann")
  const terminal = { ...defaultConfig.terminal, fontSize: defaultConfig.terminal.fontSize + 1 }
  stored.set("kept", { signedIn, config: { ...defaultConfig, terminal }, at: Date.now() + 1000 })
  // As another tab says it that could read it: this one reads it anew.
  const tab = new BroadcastChannel("veynode-next")
  tab.postMessage(null)
  await until(() => own.view().computers.length === 1)
  tab.close()
  expect(unsent.of(NEW_CHAT).text).toBe("a draft")
  expect(own.view().config.terminal).toEqual(terminal)
  unsent.clear()
  kept.setTerminal(defaultConfig.terminal)
})

test("all tabs share what is kept, and nothing is left of what an older version kept", async () => {
  stored.set("kept", { token: "old", computers: [{ id: "x", name: "Old" }] })
  spare.clear()
  // Loaded once more, as in another tab. Its name says that to Bun.
  const other = ((await import(`${"./kept"}?tab`)) as typeof import("./kept")).kept
  await other.load()
  expect(other.now()).toEqual({ signedIn: undefined, config: defaultConfig })
  const next = () => new Promise<void>((resolve) => void (stop = other.subscribe(resolve)))
  let stop = () => {}

  let heard = next()
  const { identity } = await signInWith(await computer("MacBook"))
  await heard
  stop()
  expect(other.now().signedIn?.identity.publicKey).toBe(identity.publicKey)
  // It works there too, though no script can read it.
  const { privateKey } = other.now().signedIn!.identity
  expect(privateKey).toMatchObject({ extractable: false })

  heard = next()
  kept.setTerminal({ fontSize: 20 } as never)
  await heard
  stop()
  expect(other.now()).toMatchObject({ config: { terminal: { fontSize: 20 } }, signedIn: { account: "ann" } })

  heard = next()
  other.setSignedIn(undefined)
  await heard
  await until(() => kept.now().signedIn === undefined)
  expect(stored.get("kept")).toEqual({ signedIn: undefined, config: kept.now().config, at: expect.any(Number) })
  stop()
})

test("a browser is called by its name and its device", () => {
  const nameOf = (rest: string, maxTouchPoints = 0, platform = "") =>
    browserName({ userAgent: `Mozilla/5.0 ${rest}`, maxTouchPoints, platform })
  const mac = "(Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko)"
  const iphone = "(iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)"
  expect(nameOf(`${mac} Chrome/143.0.0.0 Safari/537.36`)).toBe("Chrome on Mac")
  expect(nameOf(`${mac} Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0`)).toBe("Edge on Mac")
  expect(nameOf(`${mac} Version/26.0 Safari/605.1.15`, 5)).toBe("Safari on iPad")
  expect(nameOf(`${iphone} Version/26.0 Mobile/15E148 Safari/604.1`, 5)).toBe("Safari on iPhone")
  expect(nameOf(`${iphone} Mobile/15E148`, 5)).toBe("Safari on iPhone")
  expect(nameOf(`${iphone} CriOS/143.0.0.0 Mobile/15E148 Safari/604.1`, 5)).toBe("Chrome on iPhone")
  expect(nameOf("(X11; Linux x86_64; rv:146.0) Gecko/20100101 Firefox/146.0")).toBe("Firefox on Linux")
  expect(nameOf("(Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile")).toBe(
    "Chrome on Android",
  )
  // A large tablet asks for the site of a computer.
  const x11 = "(X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36"
  expect(nameOf(x11, 5, "Linux armv81")).toBe("Chrome on Android")
  expect(nameOf(x11, 5, "Linux x86_64")).toBe("Chrome on Linux")
  expect(nameOf("something else")).toBe("Browser")
})

test("whoever is signed in stays so while the storage fails at the start", async () => {
  await signInWith(await computer("MacBook"))
  await until(() => localStorage.getItem("veynode-signed-in") !== null)
  // As a page that was just loaded has it: the query makes it another module.
  const path = "./kept?again"
  const again = ((await import(path)) as typeof import("./kept")).kept
  failures = 4
  await again.load()
  expect(failures).toBe(0)
  expect(again.now().signedIn?.account).toBe("ann")
})

test("a storage that is empty at first does not sign anybody out", async () => {
  await signInWith(await computer("MacBook"))
  await until(() => localStorage.getItem("veynode-signed-in") !== null)
  const path = "./kept?empty"
  const again = ((await import(path)) as typeof import("./kept")).kept
  const record = stored.get("kept")
  stored.delete("kept")
  spare.delete("kept")
  const loading = again.load()
  await new Promise((resolve) => setImmediate(resolve))
  stored.set("kept", record)
  await loading
  expect(again.now().signedIn?.account).toBe("ann")
  expect(localStorage.getItem("veynode-signed-in")).not.toBeNull()
})

test("whoever was asked to sign in as both storages failed is in again once one answers", async () => {
  await signInWith(await computer("MacBook"))
  await until(() => localStorage.getItem("veynode-signed-in") !== null)
  const path = "./kept?behind"
  jest.useFakeTimers()
  try {
    const again = ((await import(path)) as typeof import("./kept")).kept
    localStorage.removeItem("veynode-signed-in")
    failures = Infinity
    let isLoaded = false
    void again.load().then(() => (isLoaded = true))
    const wait = async (seconds: number) => {
      for (let second = 0; second < seconds; second++) {
        jest.advanceTimersByTime(1000)
        await new Promise((resolve) => setImmediate(resolve))
      }
    }
    await wait(6)
    expect([isLoaded, again.now().signedIn, unread.is]).toEqual([true, undefined, true])
    failures = 0
    await wait(6)
    expect([again.now().signedIn?.account, unread.is]).toEqual(["ann", false])
  } finally {
    failures = 0
    jest.useRealTimers()
  }
})

test("what is read as somebody signs out does not bring them back", async () => {
  await signInWith(await computer("MacBook"))
  await until(() => localStorage.getItem("veynode-signed-in") !== null)
  const path = "./kept?raced"
  const again = ((await import(path)) as typeof import("./kept")).kept
  const loading = again.load()
  // What it finds is from before.
  again.setSignedIn(undefined)
  await loading
  await until(() => localStorage.getItem("veynode-signed-in") === null)
  expect(again.now().signedIn).toBeUndefined()
  // Both copies, one after the other.
  for (const copy of [spare, stored]) await until(() => !(copy.get("kept") as { signedIn?: unknown }).signedIn)
})

test("who does not want to wait for a storage that fails for good can sign in again", async () => {
  await signInWith(await computer("MacBook"))
  await until(() => localStorage.getItem("veynode-signed-in") !== null)
  const path = "./kept?given-up"
  jest.useFakeTimers()
  try {
    const again = ((await import(path)) as typeof import("./kept")).kept
    failures = Infinity
    let isLoaded = false
    void again.load().then(() => (isLoaded = true))
    const wait = async (seconds: number) => {
      for (let second = 0; second < seconds; second++) {
        jest.advanceTimersByTime(1000)
        await new Promise((resolve) => setImmediate(resolve))
      }
    }
    await wait(11)
    expect([isLoaded, again.isStuck()]).toEqual([false, true])
    again.giveUp()
    await wait(7)
    expect([isLoaded, again.isStuck()]).toEqual([true, false])
  } finally {
    failures = 0
    jest.useRealTimers()
  }
})

test("a storage that does not answer for long is told, and once it does the page goes on", async () => {
  await signInWith(await computer("MacBook"))
  await until(() => localStorage.getItem("veynode-signed-in") !== null)
  const path = "./kept?stuck"
  jest.useFakeTimers()
  try {
    const again = ((await import(path)) as typeof import("./kept")).kept
    failures = Infinity
    const loading = again.load()
    for (let second = 0; second < 11; second++) {
      jest.advanceTimersByTime(1000)
      await new Promise((resolve) => setImmediate(resolve))
    }
    expect(again.isStuck()).toBe(true)
    expect(again.now().signedIn).toBeUndefined()
    failures = 0
    jest.advanceTimersByTime(3000)
    await loading
    expect(again.isStuck()).toBe(false)
    expect(again.now().signedIn?.account).toBe("ann")
  } finally {
    failures = 0
    jest.useRealTimers()
  }
})

test("a tab that was stopped while it held a copy keeps nobody from signing in, nor from staying so", async () => {
  await signInWith(await computer("MacBook"))
  await until(() => localStorage.getItem("veynode-signed-in") !== null)
  const { signedIn } = kept.now()
  jest.useFakeTimers()
  try {
    const seconds = async (count: number) => {
      for (let tenth = 0; tenth < count * 10; tenth++) {
        jest.advanceTimersByTime(100)
        await new Promise((resolve) => setImmediate(resolve))
      }
    }
    for (const [name, copy] of Object.entries({ stored, spare })) {
      held = undefined
      const load = async (page: string) => {
        const one = ((await import(`${"./kept"}?${name}-${page}`)) as typeof import("./kept")).kept
        void one.load()
        await seconds(2)
        return one
      }
      const page = await load("before")
      held = copy
      page.setSignedIn({ ...signedIn!, account: `new in ${name}` })
      await seconds(8)
      expect(localStorage.getItem("veynode-signed-in")).toBe(`new in ${name}`)
      // Loaded anew, as for an update, while that tab is still stopped, and once it goes on.
      const after = await load("after")
      expect([after.now().signedIn?.account, after.isStuck()]).toEqual([`new in ${name}`, false])
      held = undefined
      expect((await load("later")).now().signedIn?.account).toBe(`new in ${name}`)
    }
  } finally {
    held = undefined
    jest.useRealTimers()
  }
})
