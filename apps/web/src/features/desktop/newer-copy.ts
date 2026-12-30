/** So long the news of a copy there may take. */
const NEWS_MS = 1500

/**
 * Which of two clipboards has what was copied last. The one here tells nothing before a paste, and the one there only
 * that it has changed, and that late over a long line.
 */
export class NewerCopy {
  /** The text here that is not newer than what is there. */
  #known: string | undefined
  /** It was copied there, and the person has not been elsewhere since. */
  #isThere = false
  #askedAt = -Infinity

  /** The keys that copy were pressed there. */
  copies(): void {
    this.#askedAt = performance.now()
  }

  /** Something was copied there. */
  copied(): void {
    this.#isThere = true
  }

  /** Both have this text now. */
  same(text: string): void {
    this.#known = text
  }

  /** From now on the person may copy something here. */
  leaves(): void {
    this.#isThere = false
    this.#askedAt = -Infinity
  }

  /** Whether this text, which is what the clipboard here has, is to go there before a paste. */
  isHere(text: string): boolean {
    if (text === "" || text === this.#known) return false
    return !this.#isThere && performance.now() - this.#askedAt >= NEWS_MS
  }
}
