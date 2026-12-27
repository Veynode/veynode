import { GATEWAY, type Provider } from "@veynode/protocol"

import { HOSTED, KEPT_AS } from "./hosted"

/** What the gateway led back with, and what this browser had made before: only both together sign in. */
export type FromProvider = { code: string; verifier: string }

/** Those that the account service has a secret for: another one's button would only lead to an error. */
export const PROVIDERS: { id: Provider; name: string }[] = [
  { id: "google", name: "Google" },
  { id: "github", name: "GitHub" },
]
/** For a sentence. */
export const PROVIDER_NAMES = PROVIDERS.map(({ name }) => name).join(" or ")

/** Where the accounts are. Google and GitHub lead back there only. */
const ACCOUNTS = "https://veynode.com"
const KEPT = `${KEPT_AS}social`

/** A gateway of one's own is not known to them. */
export const hasProviders = (): boolean => HOSTED && (import.meta.env.DEV || location.origin === GATEWAY)

const toText = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "")

/** Leaves the page. What comes back is at `/social`. */
export async function goToProvider(provider: Provider): Promise<void> {
  const verifier = toText(crypto.getRandomValues(new Uint8Array(32)))
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))
  localStorage.setItem(KEPT, verifier)
  const asked = new URLSearchParams({ provider, challenge: toText(new Uint8Array(digest)) })
  location.assign(`${ACCOUNTS}/api/auth/social/begin?${asked.toString()}`)
}

/** Leaves the page to connect one to the account. What comes back is at `/social` too, with `linked`. */
export async function connectProvider(asked: { provider: Provider; password: string }): Promise<void> {
  const { account } = await import("./far/account")
  location.assign(`${ACCOUNTS}/api/auth/social/begin?${new URLSearchParams({ link: await account.connect(asked) })}`)
}

/** Whoever comes back from connecting one, and why it did not work. Undefined: they come to sign in. */
export type Connected = { name: string; problem?: string }
export function readConnected(hash: string): Connected | undefined {
  const said = new URLSearchParams(hash.slice(1))
  const found = PROVIDERS.find(({ id }) => id === said.get("linked"))
  if (!found) return undefined
  const error = said.get("error")
  return { name: found.name, ...(error !== null && { problem: WORDS[error] ?? AGAIN }) }
}

/** Of the address that the gateway led to. A string: why it did not work, in words for the person. */
export function readProvider(hash: string): FromProvider | string {
  const said = new URLSearchParams(hash.slice(1))
  const verifier = localStorage.getItem(KEPT)
  localStorage.removeItem(KEPT)
  const code = said.get("code")
  if (code && verifier) return { code, verifier }
  return WORDS[said.get("error") ?? ""] ?? AGAIN
}
const AGAIN = "That did not work. Try again"
const WORDS: Record<string, string> = {
  access_denied: "You said no there, or closed it",
  account_already_linked_to_different_user: "It is connected to another Veynode account",
  email_not_verified: "Your email is not verified there. Verify it first, or sign up with a password",
  not_available: "This does not work at the moment. Sign in another way",
  too_many: "Too many tries. Wait a minute",
}
