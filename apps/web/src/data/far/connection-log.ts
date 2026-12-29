import { KEPT_AS } from "../hosted"

/** So many lines are kept, the last ones. */
const MOST = 150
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
    localStorage.setItem(KEPT, JSON.stringify([...lines(), `${new Date().toISOString()} ${what}`].slice(-MOST)))
  } catch {
    // Storage is off.
  }
}

/** Whoever uses this browser next has nothing to do with it. */
export function forgetConnections(): void {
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
