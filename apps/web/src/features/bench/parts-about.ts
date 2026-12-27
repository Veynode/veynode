import { isAbout, type Timeline, type TimelineItem } from "@veynode/chat/log"
import type { Params } from "@veynode/protocol"

import type { SessionView } from "../../data/open-sessions"

type What = Params<"session/pick">["what"]
type Part = Pick<SessionView, "timeline" | "loaded">

/** Gives a chat as it was before, as long as all that is about one thing is the same: most of what comes are words. */
export function partsAbout(what: What) {
  let given: Part | undefined
  let about: TimelineItem[] = []
  let last: Timeline | undefined
  /** How far each that was given is still right. */
  const until = new WeakMap<Timeline, number>()
  const pick = ({ timeline, loaded }: SessionView): Part => {
    if (given && timeline === last && loaded === given.loaded) return given
    last = timeline
    const now = timeline.items.filter(isAbout[what])
    const isSame =
      given?.loaded === loaded &&
      given.timeline.earlier?.seq === timeline.earlier?.seq &&
      !given.timeline.cut === !timeline.cut &&
      given.timeline.missing === timeline.missing &&
      now.length === about.length &&
      now.every((item, i) => item === about[i])
    if (!given || !isSame) {
      given = { timeline, loaded }
      about = now
    }
    // What is left out of one is told by `missing`.
    if (!timeline.cut) until.set(given.timeline, timeline.seq)
    return given
  }
  return { pick, until }
}
