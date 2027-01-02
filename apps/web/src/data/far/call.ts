import { Connection, farWire, relaySocket, type Stream, type Wire } from "@veynode/link"
import { RELAY, RelayEnd, type Route } from "@veynode/protocol"

import { KEPT_AS } from "../hosted"
import { sockets } from "../stuck"
import { account, answered, GATEWAY_AT } from "./account"
import { browserName } from "./browser-name"
import { note } from "./connection-log"
import { dialer } from "./dial"
import { kept } from "./kept"
import { routes } from "./routes"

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
/** The first requests follow each other after so long, each beside those that hang. */
const ASKED_AGAIN_AFTER_MS = 2000
/** So long each of them may take, as making a connection does where the signal is weak: the next ones go beside it. */
const SLOW_MS = 12_000
/** One that fails sooner found no network at all. */
const AT_ONCE_MS = 500
/** So many seconds a call waits for an answer before it tries a socket all the same, which most likely hangs. */
const DOUBTS = 45
/**
 * The same when the gateway has answered this page of late: Safari then keeps a connection for requests, which may be
 * dead since the network before, while a new socket gets there.
 */
const FEW_DOUBTS = 4
const OF_LATE_MS = 300_000
/** The gateway waits ten seconds for the computer before it takes a socket, and that has to get there first and back. */
const COMPUTER_MS = 14_000
/** A page that is loaded anew this long after still doubts the network. */
const DOUBTED_MS = 60_000
/** At least so long a socket has once the gateway has answered. */
const ASKS_MS = 1000
/** Making a socket takes about so many times as long as a request on a connection that is there. */
const ROUNDS = 4
/** After so long without a word, what the person does makes a page ask whether the line is still there. */
const STILL_MS = 8000
/** The computer says something at each pulse, 16 seconds apart at most. After so long one did not come. */
const MISSED_MS = 18_000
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
/** What the person does on a page. */
const ACTS = ["pointerdown", "keydown", "wheel"]
/** Of a WebSocket. */
const CONNECTING = 0
/** What a browser says of a line that broke. The relay has codes of its own. */
const BROKE = 1006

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
const DOUBT = `${KEPT_AS}doubt`
let isDoubted = false
const ANSWERED = `${KEPT_AS}answered`
try {
  freeAt = Number(sessionStorage.getItem(PLACE) ?? 0)
  isDoubted = Math.abs(Date.now() - Number(sessionStorage.getItem(DOUBT) ?? 0)) < DOUBTED_MS
  answered.at ||= Number(sessionStorage.getItem(ANSWERED) ?? 0)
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
    sessionStorage.setItem(ANSWERED, String(answered.at))
    if (isInDoubt || dialing?.isMaking()) sessionStorage.setItem(DOUBT, String(Date.now()))
    else sessionStorage.removeItem(DOUBT)
  } catch {}
})

/**
 * Whether the gateway answers, whatever it says. Without credentials Safari takes another connection than for the files
 * of the page, and one that is still being made holds up no socket. The requests of the account go over the same.
 */
const reaches = (ms = ASKED_MS): Promise<boolean> =>
  fetch(GATEWAY_AT + RELAY, {
    ...{ cache: "no-store", credentials: "omit", redirect: "manual" },
    signal: AbortSignal.timeout(ms),
  }).then(
    () => {
      answered.at = Date.now()
      return true
    },
    () => false,
  )

const seconds = (since: number) => `${((Date.now() - since) / 1000).toFixed(1)} s`

let asking: Promise<void> | undefined
/** Whether a request of these got no answer, or none for a while. */
let isSilent = false
/** How long the one took that was answered. */
let took = 0
let stopAsking = () => {}
/**
 * Asks the gateway until it answers, or no call has its turn any more. The next request does not wait for one that
 * hangs: Safari gives up a dead connection much sooner when several wait for it.
 */
const answers = () =>
  (asking ??= new Promise((resolve) => {
    isSilent = false
    const since = Date.now()
    let asks = 0
    /** When the first one went out: none does while nobody sees the page. */
    let firstAt = since
    let every = ASKED_AGAIN_AFTER_MS
    let isDone = false
    let next: ReturnType<typeof setTimeout>
    const done = () => {
      if (isDone) return
      isDone = true
      clearTimeout(next)
      asking = undefined
      resolve()
    }
    stopAsking = done
    const ask = () => {
      if (!dialing) return done()
      if (document.visibilityState !== "visible") return void (next = setTimeout(ask, ASKS_MS))
      const at = Date.now()
      if (asks++ === 0) firstAt = at
      next = setTimeout(ask, every)
      void reaches(SLOW_MS).then((isThere) => {
        if (isDone) return
        if (isThere) {
          took = Date.now() - at
          // One that is answered while the first still hangs went another way than that: the network has changed.
          if (at !== firstAt || took > ASKED_AGAIN_AFTER_MS + AT_ONCE_MS) isSilent = true
          // Whether the network was away, or only what the browser kept of it.
          if (asks > 1)
            note(`the gateway answers after ${seconds(since)}, asked ${asks} times, the last in ${seconds(at)}`)
          return done()
        }
        isSilent = true
        if (Date.now() - at >= AT_ONCE_MS) return
        clearTimeout(next)
        next = setTimeout(ask, ASKS_MS)
      })
      every = Math.min(every + 1000, ASKED_MS)
    }
    ask()
  }))

/**
 * A line broke, or a socket hung, and none has got there since: the network may be another one, or on its way. In Safari
 * a socket that is made too early holds up the next one for seconds, and a request does not. So that goes first then.
 */
let isInDoubt = isDoubted
/**
 * The last socket was ended by `watch`, and none was answered since. The next one has all its time: where the signal is
 * weak and the computer slow, each would else be ended just before it is there.
 */
let wasCut = false
let doubting: Promise<void> | undefined
/**
 * Once the gateway has answered, or after `DOUBTS`. All calls wait for the same one: a call that is made anew meanwhile,
 * as the person asks for it, does not begin again. It counts the seconds, as a phone stops the page. Few are enough only
 * while the page is seen: a phone stops it soon after that, and a socket made just before hangs when the person is back.
 */
const answersAgain = () =>
  (doubting ??= new Promise((resolve) => {
    const enough = () => (Date.now() - answered.at < OF_LATE_MS ? FEW_DOUBTS : DOUBTS)
    let most = enough()
    let waited = 0
    /** Of these, those in which the page was seen. */
    let seen = 0
    let wasSeen = true
    let isDone = false
    let next: ReturnType<typeof setTimeout>
    const done = () => {
      if (isDone) return
      isDone = true
      clearTimeout(next)
      doubting = undefined
      resolve()
    }
    const wait = () => {
      const isSeen = document.visibilityState === "visible"
      // Nothing was asked meanwhile, and the network may have to wake too. Who comes back again and again still gets there.
      if (isSeen && !wasSeen) {
        most = enough()
        waited = Math.min(seen, most - FEW_DOUBTS)
      }
      wasSeen = isSeen
      if (isSeen) seen++
      if (waited++ >= (isSeen ? most : DOUBTS)) {
        note(`the gateway is silent, a socket is tried${navigator.onLine === false ? ", no network" : ""}`)
        return done()
      }
      next = setTimeout(wait, 1000)
    }
    wait()
    void answers().then(done)
  }))

/** Calls a computer of the account through the relay, and goes on without it while it can and is worth it. What is said is encrypted from here to there. `end` ends it, `isAsked`: on purpose. `hurry`: the person does not want to wait for it any more. */
export function call(computerId: string, on: Call): { end: (isAsked?: boolean) => void; hurry: () => void } {
  let socket: WebSocket | undefined
  let connection: Connection | undefined
  let code: number | undefined
  /** Since when it has its turn. */
  let began: number | undefined
  /** Since when its socket is made. */
  let madeAt: number | undefined
  let heardAt = 0
  let late: ReturnType<typeof setTimeout> | undefined
  let again: ReturnType<typeof setTimeout> | undefined
  let watching: ReturnType<typeof setTimeout> | undefined
  let listening: ReturnType<typeof setTimeout> | undefined
  let isReady = false
  let isOver = false
  let forgets = () => {}
  let ownRoute: (() => Route) | undefined
  let answer: ReturnType<typeof setTimeout> | undefined
  const since = () => (madeAt === undefined ? "no try" : seconds(madeAt))
  const say = (what: string) => note(`${computerId.slice(0, 4)} ${what}`)
  const isDone = () => {
    const at = waiting.indexOf(mine)
    if (at >= 0) waiting.splice(at, 1)
    if (dialing !== mine) return
    dialing = undefined
    next()
  }
  const end = (isAsked = false) => {
    if (isOver) return
    isOver = true
    if (isMaking() && isSafari()) freeAt = Date.now() + PLACE_MS
    // It was tried beside a connection that may have been dead, which Safari has given up by now.
    if (isMaking()) answered.at = 0
    if (isMaking() || (isReady && !isAsked && (code ?? BROKE) === BROKE)) isInDoubt = true
    isDone()
    // A computer that is off is tried again and again.
    if (code !== RelayEnd.off)
      say(`${isReady ? `ended (${ownRoute?.().by})` : "not reached"} after ${since()}, ${code ?? "no code"}`)
    clearTimeout(late)
    clearTimeout(again)
    clearTimeout(watching)
    clearTimeout(listening)
    forgets()
    if (routes.get(computerId) === ownRoute) routes.delete(computerId)
    clearTimeout(answer)
    for (const name of SEEN) removeEventListener(name, look, true)
    for (const name of ACTS) removeEventListener(name, acted, true)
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
  /**
   * An iPhone that goes over to its mobile data may say nothing of that, and a socket from that moment hangs. When the
   * gateway was silent and then answers a request, the socket began too early and gets nowhere. When it answers at once,
   * the socket may only be waiting for the computer.
   */
  const watch = async (): Promise<void> => {
    if (!isMaking()) return
    if (document.visibilityState !== "visible") return void (watching = setTimeout(() => void watch(), ASKS_MS))
    await answers()
    if (isOver || !isMaking()) return
    const wasSilent = isSilent
    const itTook = took
    say(`still tried after ${since()}, the gateway answers${wasSilent ? " again" : ""}`)
    // That one may have hung for long on a line that is fast.
    const at = Date.now()
    const isThere = await reaches()
    if (isOver || !isMaking()) return
    if (!isThere) return watch()
    if (wasCut) return
    const age = Date.now() - madeAt!
    // Where the signal is weak, making a connection takes long, and the next request on it does not.
    const least = wasSilent ? ROUNDS * (Date.now() - at) + Math.max(0, itTook - age) : COMPUTER_MS - age
    watching = setTimeout(
      () => {
        if (!isMaking()) return
        // One that began in silence tells nothing of the sockets.
        if (!wasSilent) void sockets.ranOut(async () => true)
        wasCut = true
        cut("seen")
      },
      Math.max(ASKS_MS, least),
    )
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
  /**
   * A change of network that nobody tells of leaves a line that is only quiet. Safari has no event for it. It is asked
   * only when the page is seen again (`look`), the person does something or a pulse did not come (`listen`), as a
   * phone's radio wakes for each word.
   */
  const acted = () => {
    if (!isSafari() || answer !== undefined || document.visibilityState !== "visible") return
    if (Date.now() - heardAt >= STILL_MS) ask()
  }
  /** Somebody may only be looking at the page. While the line is there this says nothing, as each pulse comes. */
  const listen = () => {
    if (isOver) return
    const quiet = Date.now() - heardAt
    const isMissed = quiet >= MISSED_MS
    if (isMissed && answer === undefined && document.visibilityState === "visible") ask()
    // Its clock may have been set back.
    listening = setTimeout(listen, isMissed ? MISSED_MS : Math.min(MISSED_MS - quiet, MISSED_MS))
  }
  /** On either way to it: while a line is there, that is where it says what it has had. */
  const heard = () => {
    heardAt = Date.now()
    clearTimeout(answer)
    answer = undefined
  }
  for (const name of SEEN) addEventListener(name, look, true)
  for (const name of ACTS) addEventListener(name, acted, { capture: true, passive: true })
  const tooLate = () => {
    // A page that stood still meanwhile has not waited.
    const hasWaited = Date.now() - heardAt < PATIENCE_MS + LATE_MS && document.visibilityState === "visible"
    if (hasWaited && isMaking()) void sockets.ranOut(() => reaches())
    end()
  }

  const begin = async () => {
    began = Date.now()
    // Its clock may have been set back.
    heardAt = Math.max(began, Math.min(freeAt, began + PLACE_MS))
    if (heardAt > began) await new Promise((resolve) => setTimeout(resolve, heardAt - began!))
    if (isOver) return
    freeAt = 0
    if (isInDoubt && isSafari()) {
      say("asks the gateway first")
      await answersAgain()
      if (isOver) return
      heardAt = Date.now()
    }
    late = setTimeout(tooLate, PATIENCE_MS)
    const { signedIn } = kept.now()
    if (!signedIn) return end()
    const [url, protocols] = await relaySocket(signedIn, { to: computerId }, GATEWAY_AT)
    if (isOver) return
    madeAt = Date.now()
    socket = new WebSocket(url, protocols)
    socket.binaryType = "arraybuffer"
    watching = setTimeout(() => void watch(), patience.seen)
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
      clearTimeout(watching)
      // Before the next one has its turn. A request that still hangs tells nothing of it.
      isInDoubt = wasCut = false
      stopAsking()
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
            listen()
            routes.set(computerId, (ownRoute = () => route("relay")))
            on.ready(connection!, sent)
            return true
          },
          stream: (stream) => (on.aside ? on.aside(stream) : stream.close()),
          closed: () => end(),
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
      wasCut = false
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
  const mine: Turn = { computerId, begin: () => void begin().catch(() => end()), giveWay, isMaking }
  waiting.push(mine)
  next()
  return {
    end: (isAsked = true) => end(isAsked),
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
