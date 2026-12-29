import type { Route } from "@veynode/protocol"

/** So long is summed up in one line of the log. */
const PART_MS = 30_000
/** The way is looked up so often. */
const WAY_MS = 1000
/** A picture so much later than the soonest one is seen to be late. */
const LATE_MS = 200
/** More than that in a hundred is no hiccup any more. */
const MANY = 2
/** The clocks of two computers differ by so much of the time at most, or an hour later all would seem late. */
const DRIFT = 1 / 10_000

/**
 * Notes how the pictures of another computer come, for whoever wants to know why its screen stuttered. How many there
 * are says little, as a still screen sends none. So it goes by how much later than the soonest one each comes. Good
 * times are noted once, until the way is another or pictures are late. `taken`, `now`: in ms, each by a clock of its own.
 */
export function pictureLog(note: (what: string) => void, wayNow: () => Route | null) {
  let soonest = Infinity
  let last = 0
  let lookedAt = -Infinity
  let way: Route | null = null
  let since = 0
  let late: number[] = []
  let wasGood = false

  const sum = () => {
    if (late.length === 0) return
    const sorted = late.toSorted((one, other) => one - other)
    const many = sorted.filter((ms) => ms > LATE_MS).length
    const isGood = many * 100 <= MANY * sorted.length
    if (!isGood || !wasGood) {
      const at = (part: number) => Math.round(sorted[Math.floor((sorted.length - 1) * part)]!)
      const by = [way?.by ?? "unknown", way?.ms !== undefined && `${Math.round(way.ms)} ms`].filter(Boolean).join(" ")
      const seconds = Math.max(1, Math.round((last - since) / 1000))
      note(`screen (${by}): ${sorted.length} pictures in ${seconds} s, ${at(0.5)}/${at(0.95)}/${at(1)} ms late`)
    }
    wasGood = isGood
    late = []
  }
  return {
    came: (taken: number, now: number) => {
      if (now - lookedAt >= WAY_MS) {
        lookedAt = now
        const next = wayNow()
        if (next?.by !== way?.by) {
          sum()
          wasGood = false
          soonest = Infinity
        }
        way = next
      }
      if (late.length > 0 && now - since >= PART_MS) sum()
      if (late.length === 0) since = now
      soonest = Math.min(soonest + (now - last) * DRIFT, now - taken)
      last = now
      late.push(now - taken - soonest)
    },
    /** What comes next is another stream. On a slow line that is so every few seconds, and nothing to note. */
    paused: () => void (soonest = Infinity),
    ended: sum,
  }
}
