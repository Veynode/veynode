import type { ReadingPlace, Timeline } from "@veynode/chat/log"

import { opensAt, placeOf, TOP } from "../../../data/reading"

/**
 * As `opensAt`, but where what came of the last prompt has not been looked at (`isNews`) and the reader has no place of
 * their own, they begin at that prompt. An answer that fits in the view opens at its end all the same.
 */
export function opensAtNews(sessionId: string, timeline: Timeline, isNews: boolean): ReadingPlace["defaultPosition"] {
  if (!isNews || placeOf(sessionId)) return opensAt(sessionId, timeline)
  // Not one that the agent read in the middle of the work: the answer begins before it.
  const prompt = timeline.items.findLast((item) => item.kind === "prompt" && !item.waited && item.parent === undefined)
  return prompt && { key: prompt.id, top: TOP, seen: undefined }
}
