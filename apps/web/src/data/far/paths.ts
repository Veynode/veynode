import { type Path, Ranking } from "@veynode/link"

/** For less nothing is changed: nobody feels it. */
const LEAST_MS = 8

/** `candidate:1 1 UDP 2122317823 192.168.1.5 50000 typ host`, also in a line of an SDP. */
const addressIn = (candidate: string) => candidate.split(" ")[4]

/**
 * A computer that has several addresses, as with a cable or a VPN, does not dependably answer on the fastest one, and
 * keeps to the one it began with. So when they differ much, the next line is only told of the fastest.
 */
export class Paths {
  readonly #ranking = new Ranking(LEAST_MS)
  #only: string | undefined
  #isFirst = true
  /** It goes over another address all the same: the computer has answered from one that nobody told it of. */
  #isElsewhere = false
  /** The line ends because this said so. */
  #isNext = false

  /** Whether the computer may be reached at the address of this candidate. */
  lets(candidate: string): boolean {
    return this.#only === undefined || addressIn(candidate) === this.#only
  }

  /** The same for those that are in an SDP. */
  only(sdp: string): string {
    const isLet = (line: string) => !line.startsWith("a=candidate:") || this.lets(line)
    return sdp.split("\r\n").filter(isLet).join("\r\n")
  }

  /** The ways there are now, and the address that is used, if it is known. True: another line would be better. */
  look(paths: Path[], used?: string): boolean {
    const ranking = this.#ranking
    this.#isElsewhere = this.#only !== undefined && used !== undefined && used !== this.#only
    if (this.#isElsewhere) return false
    if (paths.length === 0) return false
    // While a line knows only one address, the others are remembered as they were.
    ranking.measured(paths, this.#only === undefined)
    // Without a choice nobody can say which one the computer answers on, so it may be the slowest.
    const now = this.#only ?? ranking.order.at(-1)
    if (now === undefined) return false
    const best = this.#isFirst ? ranking.better(now) : ranking.challenger(now)
    // The others may only answer after the first look.
    if (ranking.order.length > 1) this.#isFirst = false
    if (best === undefined) return false
    // What is remembered may be old, so all are tried and measured again.
    this.#only = this.#only === undefined ? best : undefined
    this.#isNext = true
    return true
  }

  /** A line has ended. `isPoor`: it was worse than the relay, so the next in the order has its turn. */
  ended(isPoor: boolean): void {
    if (isPoor && !this.#isElsewhere) {
      if (this.#only !== undefined) this.#ranking.poor(this.#only)
      this.#only = this.#ranking.order[0]
    } else if (!this.#isNext) this.#only = undefined
    this.#isFirst = this.#only === undefined
    this.#isNext = false
    this.#isElsewhere = false
  }
}
