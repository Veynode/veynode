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
  /** What has no text, such as a picture, as a paste last found it here. It cannot go there. */
  #other: string | undefined
  /** The one of those that something was copied there after. */
  #passed: string | undefined

  /** The keys that copy were pressed there. */
  copies(): void {
    this.#askedAt = performance.now()
  }

  /** Something was copied there. */
  copied(): void {
    this.#isThere = true
    this.#passed = this.#other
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
    return !this.#isThere && !this.#isAsked()
  }

  /**
   * Whether this, which has no text and is what the clipboard here has, was copied last: then a paste there would give
   * something older. Empty for a clipboard with text, or with nothing.
   */
  isStuck(other: string): boolean {
    if (other === "") return false
    this.#other = other
    if (this.#isThere) this.#passed = other
    return other !== this.#passed && !this.#isAsked()
  }

  #isAsked(): boolean {
    return performance.now() - this.#askedAt < NEWS_MS
  }
}
