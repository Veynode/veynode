import { GATEWAY, type Provider } from "@veynode/protocol"

import { HOSTED } from "./hosted"
import { KEPT, PROVIDERS } from "./social"

// Apart from what reads the way back (`social.ts`): that is in the first script, and this only with a page that signs in.

/** For a sentence. */
export const PROVIDER_NAMES = PROVIDERS.map(({ name }) => name).join(" or ")

/** Where the accounts are. Google and GitHub lead back there only. */
const ACCOUNTS = "https://veynode.com"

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

const WORDS: Record<string, string> = {
  access_denied: "You said no there, or closed it",
  account_already_linked_to_different_user: "It is connected to another Veynode account",
  email_not_verified: "Your email is not verified there. Verify it first, or sign up with a password",
  not_available: "This does not work at the moment. Sign in another way",
  too_many: "Too many tries. Wait a minute",
}
/** Why it did not work, for the person. */
export const wordsFor = (error: string): string => WORDS[error] ?? "That did not work. Try again"
