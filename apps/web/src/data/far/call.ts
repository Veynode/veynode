import { Connection, farWire, relaySocket, type Stream, type Wire } from "@veynode/link"
import { RELAY, RelayEnd, type Route } from "@veynode/protocol"

import { KEPT_AS } from "../hosted"
import { sockets } from "../stuck"
import { account, GATEWAY_AT } from "./account"
import { browserName } from "./browser-name"
import { note } from "./connection-log"
import { dialer } from "./dial"
import { kept } from "./kept"

/** The relay waits ten seconds for the computer. A network that swallows everything says nothing for minutes. */
const PATIENCE_MS = 20_000
/**
 * One that is still being made when the page is seen or has a network again began in the network before, and may wait for
 * an answer that never comes. Safari makes no other one to the gateway meanwhile. A slow one is not to be ended again
 * and again.
 */
const STALE_MS = 3000
/**
 * Also a slow one is there by then. One that is still being made after this is left to run out, which tells whether any
 * gets there: else somebody who looks at the page now and then, or asks each time they can, would keep it from telling.
 */
const LONG_MS = 12_000
/**
 * Safari keeps the place of one that was ended while it was being made, for a little less than this. One that is made
 * meanwhile may never leave it, not even after that. Others make the next one at once.
 */
const PLACE_MS = 6000
/** In this time the call that the person asked for is here again after the one that hung. */
const ASKED_AGAIN_MS = 100
/** The computer is heard every 15 seconds. */
const QUIET_MS = 30_000
/**
 * The other end of the relay says within half a second that it has had something. Also on a line that is slow with a
 * photo something is heard in this time: it goes in small parts.
 */
const ANSWER_MS = 8000
/** So long the gateway has for a word when no socket gets there. */
const ASKED_MS = 4000
/** A timer that comes so late has waited for the page. */
const LATE_MS = 400
/** As small as those parts are, also of what is not long. */
const PART = 16 * 1024

type Call = {
  /** Whether that computer may be reached without the relay. */
  mayGoStraight: () => boolean
  /** `sent` is to be told when something is sent: if nothing is heard after that, the line is dead. */
  ready: (connection: Connection, sent: () => void) => void
  /** The computer has something long to say. */
  aside?: (stream: Stream) => void
  /** Once, also when it could not begin, or was ended here. `code`: `RelayEnd`, if the relay closed it. */
  closed: (code?: number) => void
}

const routes = new Map<string, () => Route>()
/** How this page reaches that computer now. null: it does not. */
export const routeTo = (computerId: string): Route | null => routes.get(computerId)?.() ?? null

/**
 * Calls `then` when this device is in another network, where the browser says so. Returns what ends that. `change` would
 * also come with each new estimate of how fast it is.
 */
function moves(then: () => void): () => void {
  // Safari and Firefox have none.
  const { connection } = navigator as Navigator & { connection?: EventTarget }
  addEventListener("online", then)
  connection?.addEventListener("typechange", then)
  return () => {
    removeEventListener("online", then)
    connection?.removeEventListener("typechange", then)
  }
}

/** Heard before the link is told to hurry (node.ts). */
const SEEN = ["visibilitychange", "online"]
/** Of a WebSocket. */
const CONNECTING = 0

/**
 * How old one has to be to be ended, for all computers: they have the same gateway. It grows with each that is ended, as
 * such events may come again and again, and a slow one has to get there. Apart for what the person asks for: they do so
 * without a network too, and that says nothing of how slow one is.
 */
const patience = { seen: STALE_MS, asked: STALE_MS }
type Turn = { computerId: string; begin: () => void; giveWay: () => void; isMaking: () => boolean }
/**
 * A browser makes one socket to a host at a time, and says nothing of those that wait. So they wait here, and the time
 * of each begins with its turn: else they would end each other just before they are there.
 */
const waiting: Turn[] = []
let dialing: Turn | undefined
/** The computer whose turn is next, as the person asked for it. */
let wanted: string | undefined
/** Its call has just been ended, and the new one is about to come. */
let isKept = false
/** It went before one that had waited longer, whose turn is next then, whatever the person asks for. */
let isPassed = false
/** This is that turn. */
let isOwed = false
const PLACE = `${KEPT_AS}place`
/** When the browser has let go of the last one that got nowhere, also of one of this page before it was loaded again. */
let freeAt = 0
try {
  freeAt = Number(sessionStorage.getItem(PLACE) ?? 0)
} catch {
  // Then the first one may take longer.
}

function next(): void {
  if (dialing) return
  const asked = waiting.findIndex(({ computerId }) => computerId === wanted)
  isOwed = isPassed && waiting.length > 0
  if (asked < 0 && isKept && !isOwed) return
  const at = isOwed ? 0 : Math.max(asked, 0)
  isPassed = at > 0
  if (at === asked) {
    wanted = undefined
    isKept = false
  }
  ;[dialing] = waiting.splice(at, 1)
  dialing?.begin()
}

/** Also every browser of an iPhone. No other has these events. */
const isSafari = () => "GestureEvent" in globalThis

addEventListener("pagehide", () => {
  if (!isSafari()) return
  const at = dialing?.isMaking() ? Date.now() + PLACE_MS : freeAt
  try {
    sessionStorage.setItem(PLACE, String(at))
  } catch {}
})

/** Whether the gateway answers, whatever it says. */
const reaches = () =>
  fetch(GATEWAY_AT + RELAY, { cache: "no-store", signal: AbortSignal.timeout(ASKED_MS) }).then(
    () => true,
    () => false,
  )

/** Calls a computer of the account through the relay, and goes on without it while it can and is worth it. What is said is encrypted from here to there. `end` ends it. `hurry`: the person does not want to wait for it any more. */
export function call(computerId: string, on: Call): { end: () => void; hurry: () => void } {
  let socket: WebSocket | undefined
  let connection: Connection | undefined
  let code: number | undefined
  /** Since when it is made: undefined while it waits for its turn. */
  let began: number | undefined
  let heardAt = 0
  let late: ReturnType<typeof setTimeout> | undefined
  let again: ReturnType<typeof setTimeout> | undefined
  let isReady = false
  let isOver = false
  let forgets = () => {}
  let ownRoute: (() => Route) | undefined
  let answer: ReturnType<typeof setTimeout> | undefined
  const since = () => (began === undefined ? "no turn" : `${((Date.now() - began) / 1000).toFixed(1)} s`)
  const say = (what: string) => note(`${computerId.slice(0, 4)} ${what}`)
  const isDone = () => {
    const at = waiting.indexOf(mine)
    if (at >= 0) waiting.splice(at, 1)
    if (dialing !== mine) return
    dialing = undefined
    next()
  }
  const end = () => {
    if (isOver) return
    isOver = true
    if (isMaking() && isSafari()) freeAt = Date.now() + PLACE_MS
    isDone()
    // A computer that is off is tried again and again.
    if (code !== RelayEnd.off)
      say(`${isReady ? `ended (${ownRoute?.().by})` : "not reached"} after ${since()}, ${code ?? "no code"}`)
    clearTimeout(late)
    clearTimeout(again)
    forgets()
    if (routes.get(computerId) === ownRoute) routes.delete(computerId)
    clearTimeout(answer)
    for (const name of SEEN) removeEventListener(name, look, true)
    // Whatever a browser makes of closing it, the next call has to come.
    try {
      connection?.close()
    } finally {
      socket?.close()
      // Or this browser did not say for a day that it is there. Asked, the account says which, and the next call goes through.
      if (code === RelayEnd.signedOut) account.read().catch(() => {})
      on.closed(code)
    }
  }
  /** Ends one that is still being made, which may only have been slow. */
  const cut = (by: keyof typeof patience) => {
    patience[by] = Math.min(2 * patience[by], LONG_MS)
    end()
  }
  const isMaking = () => socket?.readyState === CONNECTING
  const isRunningOut = () => {
    const age = Date.now() - heardAt
    return isMaking() && age >= LONG_MS && age < PATIENCE_MS
  }
  // A phone stops a page that nobody looks at, and nobody tells it then that a connection has gone. It ends before the
  // link is told to hurry (node.ts), which listens further in.
  const look = () => {
    if (document.visibilityState !== "visible" || began === undefined) return
    const age = Date.now() - heardAt
    if (!isMaking()) return age <= QUIET_MS ? ask() : end()
    if (age > patience.seen) return isRunningOut() ? undefined : cut("seen")
    // It may hang all the same, and nothing else may come that tells.
    again ??= setTimeout(lookAgain, patience.seen)
  }
  const lookAgain = () => {
    again = undefined
    if (isMaking() && !isRunningOut() && document.visibilityState === "visible") cut("seen")
  }
  /** It may be dead for a shorter time: another network, such as the phone's own after the Wi-Fi, says nothing of it. */
  const ask = () => {
    if (!isReady || isOver) return
    connection?.ping()
    sent()
  }
  const sent = () => {
    const at = Date.now()
    answer ??= setTimeout(() => {
      answer = undefined
      // The page stood still meanwhile, and what has come may not be heard yet.
      if (Date.now() - at > ANSWER_MS + LATE_MS) ask()
      else end()
    }, ANSWER_MS)
  }
  /** On either way to it: while a line is there, that is where it says what it has had. */
  const heard = () => {
    heardAt = Date.now()
    clearTimeout(answer)
    answer = undefined
  }
  for (const name of SEEN) addEventListener(name, look, true)
  const tooLate = () => {
    // A page that stood still meanwhile has not waited.
    const hasWaited = Date.now() - heardAt < PATIENCE_MS + LATE_MS && document.visibilityState === "visible"
    if (hasWaited && isMaking()) void sockets.ranOut(reaches)
    end()
  }

  const begin = async () => {
    began = Date.now()
    // Its clock may have been set back.
    heardAt = Math.max(began, Math.min(freeAt, began + PLACE_MS))
    late = setTimeout(tooLate, heardAt - began + PATIENCE_MS)
    if (heardAt > began) await new Promise((resolve) => setTimeout(resolve, heardAt - began!))
    if (isOver) return
    freeAt = 0
    const { signedIn } = kept.now()
    if (!signedIn) return end()
    const [url, protocols] = await relaySocket(signedIn, { to: computerId }, GATEWAY_AT)
    if (isOver) return
    socket = new WebSocket(url, protocols)
    socket.binaryType = "arraybuffer"
    const straight = dialer()
    const dial: typeof straight =
      straight &&
      ((...of) => {
        // Before this device's address is asked for or told.
        if (!on.mayGoStraight()) throw new Error("It is only reached through the relay")
        return straight(...of)
      })
    const { wire, hear, hurry, route } = farWire(socket as Wire, dial, () => connection, heard)
    forgets = moves(hurry)
    socket.onopen = () => {
      clearTimeout(late)
      isDone()
      if (Date.now() - heardAt < STALE_MS) patience.seen = patience.asked = STALE_MS
      heardAt = Date.now()
      sockets.answered()
      connection = Connection.start(
        { ...wire, part: () => PART },
        signedIn.identity,
        computerId,
        { name: browserName(navigator), addresses: [] },
        {
          ready: () => {
            isReady = true
            say(`there after ${since()}`)
            routes.set(computerId, (ownRoute = () => route("relay")))
            on.ready(connection!, sent)
            return true
          },
          stream: (stream) => (on.aside ? on.aside(stream) : stream.close()),
          closed: end,
        },
      )
    }
    socket.onmessage = ({ data }: MessageEvent<string | ArrayBuffer>) => {
      heard()
      hear(typeof data === "string" ? data : new Uint8Array(data))
    }
    socket.onclose = (event) => {
      if (isOver) return
      sockets.answered()
      code = event.code
      // What came before that is still heard.
      if (connection) connection.ended()
      else end()
    }
  }
  /** One that has only just begun goes on: whoever asks again and again would never get there. */
  const goesOn = () => Date.now() - heardAt <= patience.asked || isRunningOut()
  const giveUp = () => (isMaking() ? cut("asked") : end())
  const giveWay = () => {
    if (!isOwed && !goesOn()) giveUp()
  }
  const mine: Turn = { computerId, begin: () => void begin().catch(end), giveWay, isMaking }
  waiting.push(mine)
  next()
  return {
    end,
    hurry: () => {
      if (isReady || isOver) return
      wanted = computerId
      if (began === undefined) return dialing?.giveWay()
      if (goesOn()) return
      isKept = true
      setTimeout(() => {
        isKept = false
        next()
      }, ASKED_AGAIN_MS)
      giveUp()
    },
  }
}
