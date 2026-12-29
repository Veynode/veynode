import { KEPT_AS } from "../hosted"

/** So many lines are kept, the last ones. */
const MOST = 150
/** And so many of these on how the pictures of a screen come, or a bad hour of them would leave nothing else. */
const MOST_SCREENS = 40
const SCREEN = " screen ("
const KEPT = `${KEPT_AS}connections`

function lines(): string[] {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(KEPT) ?? "[]")
    return Array.isArray(kept) ? kept.filter((line) => typeof line === "string") : []
  } catch {
    return []
  }
}

/**
 * What became of the connections of this browser, for whoever wants to know why one went: a phone says nothing of that
 * afterwards. It stays here, also when the page is loaded again, and has neither names nor addresses in it.
 */
export function note(what: string): void {
  try {
    const all = [...lines(), `${new Date().toISOString()} ${what}`]
    const [tooMany] = all.filter((line) => line.includes(SCREEN)).slice(0, -MOST_SCREENS)
    localStorage.setItem(KEPT, JSON.stringify(all.filter((line) => line !== tooMany).slice(-MOST)))
  } catch {
    // Storage is off.
  }
}

let forgotten = 0

/** For what goes on for a while: once the log was forgotten, its last word does not belong to the next person's. */
export function noter(): typeof note {
  const its = forgotten
  return (what) => {
    if (its === forgotten) note(what)
  }
}

/** Whoever uses this browser next has nothing to do with it. */
export function forgetConnections(): void {
  forgotten++
  try {
    localStorage.removeItem(KEPT)
  } catch {
    // As above.
  }
}

export const connectionLog = (): string => lines().join("\n")

/** What the browser says of the page and the network. */
export function noteAll(): void {
  note("loaded")
  for (const name of ["online", "offline", "pageshow", "pagehide"]) addEventListener(name, () => note(name))
  document.addEventListener("visibilitychange", () => note(document.visibilityState))
}
