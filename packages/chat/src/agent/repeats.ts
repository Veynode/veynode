import type { ChatApp } from "../apps/bridge"
import type { Timeline, TimelineItem, ToolItem } from "./timeline"

type AppItem = ToolItem & { app: ChatApp }
const hasCard = (item: TimelineItem): item is AppItem =>
  item.kind === "tool" && item.app !== undefined && !item.forFile && !item.parent

/** How an App is called in what `withoutRepeats` gets, by the `serverKey` of its server and its tool. */
export const appKey = (server: string, tool: string): string => `${server}\n${tool}`

/** The calls without their Apps: the same again each time. */
const bare = new WeakMap<TimelineItem, TimelineItem>()
function withoutApp(item: AppItem): TimelineItem {
  let step = bare.get(item)
  if (!step) bare.set(item, (step = { ...item, app: undefined }))
  return step
}

/**
 * The timeline with one card for each App that goes on by itself, such as a simulator, however often it was opened: the
 * agent's last one that came to something. Its other calls are steps like all others, and where the person opened it
 * there is nothing. `lasting`: these Apps, by their `appKey`. Any other, such as a chart, is what came of one call, and
 * keeps each of its cards.
 */
export function withoutRepeats(timeline: Timeline, lasting: ReadonlySet<string>): Timeline {
  const { items, cut } = timeline
  const keyOf = ({ app }: AppItem) => appKey(app.server, app.call?.tool ?? "")
  const kept = new Map<string, AppItem>()
  for (const item of cut ? [...items, ...cut] : items) {
    if (!hasCard(item) || !item.app.result || item.app.result.isError || !lasting.has(keyOf(item))) continue
    const before = kept.get(keyOf(item))
    if (!before || before.byPerson || !item.byPerson) kept.set(keyOf(item), item)
  }
  if (kept.size === 0) return timeline
  let isSame = true
  const left = items.flatMap((item) => {
    // One that is on its way may still fail.
    if (!hasCard(item) || item.app.result === undefined) return [item]
    const one = kept.get(keyOf(item))
    if (!one || one.id === item.id) return [item]
    isSame = false
    return item.byPerson ? [] : [withoutApp(item)]
  })
  return isSame ? timeline : { ...timeline, items: left }
}
