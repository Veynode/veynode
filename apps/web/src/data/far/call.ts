import { Connection, farWire, relaySocket, type Stream, type Wire } from "@veynode/link"
import { RelayEnd, type Route } from "@veynode/protocol"

import { account, GATEWAY_AT } from "./account"
import { browserName } from "./browser-name"
import { dialer } from "./dial"
import { kept } from "./kept"

/** The relay waits ten seconds for the computer. A network that swallows everything says nothing for minutes. */
const PATIENCE_MS = 20_000
/** The computer is heard every 15 seconds. */
const QUIET_MS = 30_000
/**
 * The other end of the relay says within half a second that it has had something. Also on a line that is slow with a
 * photo something is heard in this time: it goes in small parts.
 */
const ANSWER_MS = 8000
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

/** Calls a computer of the account through the relay, and goes on without it while it can and is worth it. What is said is encrypted from here to there. Returns what ends it. */
export function call(computerId: string, on: Call): () => void {
  let socket: WebSocket | undefined
  let connection: Connection | undefined
  let code: number | undefined
  let heardAt = Date.now()
  let isReady = false
  let isOver = false
  let forgets = () => {}
  let ownRoute: (() => Route) | undefined
  let answer: ReturnType<typeof setTimeout> | undefined
  const end = () => {
    if (isOver) return
    isOver = true
    clearTimeout(late)
    forgets()
    if (routes.get(computerId) === ownRoute) routes.delete(computerId)
    clearTimeout(answer)
    removeEventListener("visibilitychange", look, true)
    removeEventListener("online", look)
    connection?.close()
    socket?.close()
    // Or this browser did not say for a day that it is there. Asked, the account says which, and the next call goes through.
    if (code === RelayEnd.signedOut) account.read().catch(() => {})
    on.closed(code)
  }
  // A phone stops a page that nobody looks at, and nobody tells it then that a connection has gone. It ends before the
  // link is told to hurry (node.ts), which listens further in.
  const look = () => {
    if (document.visibilityState !== "visible") return
    if (Date.now() - heardAt > QUIET_MS) end()
    else ask()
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
  addEventListener("visibilitychange", look, true)
  addEventListener("online", look)
  const late = setTimeout(end, PATIENCE_MS)

  const begin = async () => {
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
      connection = Connection.start(
        { ...wire, part: () => PART },
        signedIn.identity,
        computerId,
        { name: browserName(navigator), addresses: [] },
        {
          ready: () => {
            isReady = true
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
      code = event.code
      // What came before that is still heard.
      if (connection) connection.ended()
      else end()
    }
  }
  begin().catch(end)
  return end
}
