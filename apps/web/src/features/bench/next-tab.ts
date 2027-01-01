/**
 * The tab that comes to the front when these close: the one the person was in before (`recent`, the last one first). If
 * they were in none of those that are left, it is the one to the right of the one in front, or the last.
 */
export function nextTab(
  tabs: readonly string[],
  front: string | undefined,
  closing: readonly string[],
  recent: readonly string[] = [],
) {
  if (front === undefined || !closing.includes(front)) return front
  const closed = new Set(closing)
  const left = tabs.filter((id) => !closed.has(id))
  const available = new Set(left)
  const before = recent.find((id) => available.has(id))
  if (before !== undefined) return before
  return tabs.slice(tabs.indexOf(front)).find((id) => !closed.has(id)) ?? left.at(-1)
}

/** Where a tab goes among all of them, when the person drops it at `to` among those that are shown. */
export function placeAmongAll(all: readonly string[], shown: readonly string[], id: string, to: number): number {
  const others = all.filter((one) => one !== id)
  const next = shown.filter((one) => one !== id)[to]
  return next === undefined ? others.length : others.indexOf(next)
}

/** The same where the strip has those of others too: its place among its `own`, which stand together. */
export const placeAmongOwn = (strip: readonly string[], own: readonly string[], id: string, to: number): number => {
  const here = new Set(own)
  return strip
    .filter((one) => one !== id)
    .toSpliced(to, 0, id)
    .filter((one) => here.has(one))
    .indexOf(id)
}
