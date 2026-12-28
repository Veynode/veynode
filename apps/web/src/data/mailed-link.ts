import { type Asking, readAsking, readScanned, type Scan } from "@veynode/link"
import { atom, getDefaultStore } from "jotai"

import { BASE, HOSTED, KEPT_AS, MOVED_TO } from "./hosted"
import { type Connected, type FromProvider, readConnected, readProvider } from "./social"

/**
 * What a link in a mail of the gateway was for. `reset`: its token lets the person choose a new password. `login` is of no
 * mail: `vn login` has opened it, and waits to be let in. Nor is `phone`: this one has scanned it on a computer, and `scan` is what was in that.
 * `social`: from Google or GitHub. `from`: what signs in with it, or why it did not work. `asking`: which computer waits.
 */
type MailedLink =
  | { is: "verified" | "expired" }
  | { is: "reset"; token: string }
  | { is: "login"; asking: Asking }
  | { is: "phone"; scan: Scan }
  | { is: "social"; from: FromProvider | string; asking?: Asking | undefined }

/** The one that led here, until the person goes on. No page of the stack: it is there before anybody is signed in. */
export const mailedLink = atom<MailedLink>()

const KEPT = `${KEPT_AS}asking`

/** Google and GitHub leave the page: the computer that waits is still to be let in when they lead back to this tab. */
export function keepAsking(): void {
  const link = getDefaultStore().get(mailedLink)
  if (link && "asking" in link && link.asking) sessionStorage.setItem(KEPT, JSON.stringify(link.asking))
}

function keptAsking(): Asking | undefined {
  const kept = sessionStorage.getItem(KEPT)
  sessionStorage.removeItem(KEPT)
  return kept ? (JSON.parse(kept) as Asking) : undefined
}

/** Said once in the Settings of the account, where the person had left from. */
export const connected = atom<Connected>()

/** Takes it out of the address, where others could read the token. To be called before the stack reads that. */
export function takeLink(): void {
  if (!HOSTED) return
  const page = location.pathname.slice(BASE.length)
  if (page === "login") {
    const asking = readAsking(location.hash)
    getDefaultStore().set(mailedLink, asking ? { is: "login", asking } : { is: "expired" })
    history.replaceState(history.state, "", BASE)
  }
  if (page === "phone") {
    const scan = readScanned(location.hash)
    getDefaultStore().set(mailedLink, scan ? { is: "phone", scan } : { is: "expired" })
    history.replaceState(history.state, "", BASE)
  }
  const back = page === "social" && readConnected(location.hash)
  if (back) {
    getDefaultStore().set(connected, back)
    history.replaceState(history.state, "", `${BASE}settings/account`)
  } else if (page === "social") {
    getDefaultStore().set(mailedLink, { is: "social", from: readProvider(location.hash), asking: keptAsking() })
    history.replaceState(history.state, "", BASE)
  }
  if (page !== "verified" && page !== "reset") return
  const asked = new URLSearchParams(location.search)
  const token = asked.get("token")
  const isGood = page === "verified" ? !asked.has("error") : token
  getDefaultStore().set(mailedLink, !isGood ? { is: "expired" } : token ? { is: "reset", token } : { is: "verified" })
  history.replaceState(history.state, "", BASE)
  // The mails lead to the address before, also for who signs up at the one there is now.
  if (MOVED_TO) location.replace(`${MOVED_TO}/${page}${asked.size > 0 ? `?${asked.toString()}` : ""}`)
}
