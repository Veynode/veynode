import type { PromptContent } from "@veynode/protocol"
import { KEPT_AS } from "./hosted"

type Receipt = { id: string; sessionId: string; fingerprint: string; at: number }

/** The drafts themselves already live in kept-unsent. Keep only the request identity across a tab reload. */
export class Receipts {
  readonly #key: string
  readonly #entries = new Map<string, Receipt>()
  readonly #previous = new Set<string>()
  #ordered = Promise.resolve()

  constructor(
    device: string,
    private readonly storage: Pick<Storage, "getItem" | "setItem" | "removeItem">,
  ) {
    this.#key = KEPT_AS + "receipts:" + device
    try {
      const saved: Receipt[] = JSON.parse(storage.getItem(this.#key) ?? "[]")
      for (const item of saved) {
        if (typeof item.id !== "string" || typeof item.sessionId !== "string" || !(Date.now() - item.at < 86400000))
          continue
        this.#entries.set(item.id, item)
        this.#previous.add(item.id)
      }
    } catch {
      // Storage can be unavailable in a private tab.
    }
  }

  #save() {
    try {
      if (this.#entries.size) this.storage.setItem(this.#key, JSON.stringify([...this.#entries.values()].slice(-100)))
      else this.storage.removeItem(this.#key)
    } catch {
      // The live connection still retries with the same id.
    }
  }

  /** Only reuse a request restored on load. Two deliberate identical sends in this page get different ids. */
  prepare(way: string, prompt: PromptContent[], id: string, sessionId: string, first = false) {
    const result = this.#ordered
      .then(async () => {
        const bytes = new TextEncoder().encode(JSON.stringify([way, first ? null : sessionId, prompt]))
        const hash = await crypto.subtle.digest("SHA-256", bytes)
        const fingerprint = Array.from(new Uint8Array(hash)).join("-")
        const previous = [...this.#entries.values()].find(
          (one) => this.#previous.has(one.id) && one.fingerprint === fingerprint,
        )
        if (previous) {
          this.#previous.delete(previous.id)
          return previous
        }
        this.#entries.set(id, { id, sessionId, fingerprint, at: Date.now() })
        this.#save()
        return { id, sessionId }
      })
      .catch(() => ({ id, sessionId }))
    this.#ordered = result.then(() => {})
    return result
  }

  forget(id: string) {
    this.#previous.delete(id)
    if (this.#entries.delete(id)) this.#save()
  }
}
