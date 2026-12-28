import type { Provider } from "@veynode/protocol"

import { KEPT_AS } from "./hosted"

/** What the gateway led back with, and what this browser had made before: only both together sign in. */
export type FromProvider = { code: string; verifier: string }

/** Those that the account service has a secret for: another one's button would only lead to an error. */
export const PROVIDERS: { id: Provider; name: string }[] = [
  { id: "google", name: "Google" },
  { id: "github", name: "GitHub" },
]
/** Under this the browser keeps what it made before it left. */
export const KEPT = `${KEPT_AS}social`

/** Whoever comes back from connecting one, and what the gateway calls why it did not work. Undefined: they come to sign in. */
export type Connected = { name: string; problem?: string }
export function readConnected(hash: string): Connected | undefined {
  const said = new URLSearchParams(hash.slice(1))
  const found = PROVIDERS.find(({ id }) => id === said.get("linked"))
  if (!found) return undefined
  const error = said.get("error")
  return { name: found.name, ...(error !== null && { problem: error }) }
}

/** Of the address that the gateway led to. A string: what it calls why it did not work (`wordsFor`). */
export function readProvider(hash: string): FromProvider | string {
  const said = new URLSearchParams(hash.slice(1))
  const verifier = localStorage.getItem(KEPT)
  localStorage.removeItem(KEPT)
  const code = said.get("code")
  if (code && verifier) return { code, verifier }
  return said.get("error") ?? ""
}
