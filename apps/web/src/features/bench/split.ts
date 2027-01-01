import { nextTab } from "./next-tab"

export type Side = "left" | "right" | "top" | "bottom"

/** A part of the bench with a strip of its own. */
export type Pane = { id: number; tabs: readonly string[]; front: string | undefined }
/** Two parts side by side or one above the other. The first is the left one, or the upper. */
export type Split = {
  across: boolean
  /** The first one's part of the room. */
  share: number
  parts: readonly [Layout, Layout]
}
export type Layout = Pane | Split
/** Which part of a split, and which of that, and so on. */
export type Path = readonly (0 | 1)[]

/** How a session's bench is laid out on this device. The tabs themselves, and their order, are the node's. */
export type Arrangement = {
  layout: Layout
  /** The pane that was used last. What is opened comes there. */
  used: number
  /** The one under the chat, and its part of the height. If it has all the tabs, the layout is one pane without any. */
  below?: { pane: Pane; share: number } | undefined
}

/** More would be too small to work in. */
const MOST_PANES = 4

export const isSplit = (layout: Layout): layout is Split => "parts" in layout
export const panesOf = (layout: Layout): Pane[] => (isSplit(layout) ? layout.parts.flatMap(panesOf) : [layout])
/** Also the one under the chat, at the end. Without the empty one that is beside the chat then. */
export const shownPanes = ({ layout, below }: Arrangement): Pane[] =>
  below ? [...panesOf(layout).filter(({ tabs }) => tabs.length > 0), below.pane] : panesOf(layout)
export const paneWith = (now: Arrangement, tab: string) => shownPanes(now).find(({ tabs }) => tabs.includes(tab))
/** All of them are under the chat. */
export const isOnlyBelow = ({ layout, below }: Arrangement): boolean =>
  below !== undefined && panesOf(layout).every(({ tabs }) => tabs.length === 0)

/** How many panes stand side by side where most do, or one above the other. */
export const countOf = (layout: Layout, across: boolean): number => {
  if (!isSplit(layout)) return 1
  const [first, second] = [countOf(layout.parts[0], across), countOf(layout.parts[1], across)]
  return layout.across === across ? first + second : Math.max(first, second)
}

/** The same with every split one above the other: for a sheet that has no room for them side by side. */
export const stacked = (layout: Layout): Layout =>
  isSplit(layout) ? { ...layout, across: false, parts: [stacked(layout.parts[0]), stacked(layout.parts[1])] } : layout

/** Each pane as `change` makes it. One that it takes away leaves its room to the other part. */
function eachPane(layout: Layout, change: (pane: Pane) => Layout | undefined): Layout | undefined {
  if (!isSplit(layout)) return change(layout)
  const [first, second] = [eachPane(layout.parts[0], change), eachPane(layout.parts[1], change)]
  return first && second ? { ...layout, parts: [first, second] } : (first ?? second)
}

/** The same with the one under the chat. */
function everyPane(
  { layout, below }: Arrangement,
  change: (pane: Pane) => Pane | undefined,
  split: (pane: Pane) => Layout | undefined = change,
): Pick<Arrangement, "below"> & { layout: Layout | undefined } {
  const pane = below && change(below.pane)
  const empty = pane && { id: panesOf(layout)[0]!.id, tabs: [], front: undefined }
  return { layout: eachPane(layout, split) ?? empty, below: pane && { ...below, pane } }
}

/**
 * The bench with the tabs there are now, of which the address names one. A new tab is in the pane that was used last,
 * and a pane without tabs goes, unless it is the only one. Under the chat comes only a new one of `blanks`, and what
 * takes the place of the one in front there: all else, such as a file from the chat, needs the height beside it.
 */
export function arrange(
  kept: Arrangement | undefined,
  ids: readonly string[],
  named: string | undefined,
  blanks: readonly string[] = [],
): Arrangement {
  const whole = { id: 0, tabs: ids, front: undefined }
  const before: Arrangement = kept ?? { layout: whole, used: 0 }
  const { layout, used, below } = before
  // In one pane the node already gives us the entire strip in order.
  if (!below && !isSplit(layout)) {
    if (!ids.length) return { layout: whole, used: whole.id }
    const front = [named, layout.front].find((id) => id !== undefined && ids.includes(id)) ?? ids[0]
    return { layout: { ...layout, tabs: ids, front }, used: layout.id }
  }
  const panesBefore = panesOf(layout)
  const known = new Set<string>()
  for (const pane of panesBefore) for (const tab of pane.tabs) known.add(tab)
  if (below) for (const tab of below.pane.tabs) known.add(tab)
  const last = panesBefore.find(({ id }) => id === used) ?? panesBefore[0]
  const usesBelow = below?.pane.id === used
  const isReplaced = usesBelow && below.pane.front !== undefined && !ids.includes(below.pane.front)
  const blank = usesBelow && !isReplaced ? new Set(blanks) : undefined
  const homeOf = (id: string) => (usesBelow && (isReplaced || blank?.has(id)) ? below.pane : last)
  const next = everyPane(before, (pane) => {
    const own = new Set(pane.tabs)
    const tabs = ids.filter((id) => (known.has(id) ? own.has(id) : pane === homeOf(id)))
    const added = pane === below?.pane && isReplaced ? tabs.find((id) => !known.has(id)) : undefined
    const front = [named, pane.front, added].find((id) => id !== undefined && tabs.includes(id)) ?? tabs[0]
    return tabs.length > 0 ? { ...pane, tabs, front } : undefined
  })
  const now = { layout: next.layout ?? whole, used, ...(next.below && { below: next.below }) }
  const panes = shownPanes(now)
  const at =
    panes.find(({ tabs }) => named !== undefined && tabs.includes(named)) ?? panes.find(({ id }) => id === used)
  return { ...now, used: (at ?? panes[0]!).id }
}

const without = (pane: Pane, tab: string): Pane => ({
  ...pane,
  tabs: pane.tabs.filter((id) => id !== tab),
  front: nextTab(pane.tabs, pane.front, [tab]),
})

const newId = ({ layout, below }: Arrangement) =>
  Math.max(...panesOf(layout).map(({ id }) => id), below?.pane.id ?? 0) + 1
const takeFrom = (tab: string) => (pane: Pane) => {
  const left = without(pane, tab)
  return left.tabs.length > 0 ? left : undefined
}

/** The tab gets a new pane on that side of the one with the id `beside`. `blank`: what stays there if it was all. */
export function splitOff(now: Arrangement, tab: string, beside: number, side: Side, blank?: string): Arrangement {
  const id = newId(now)
  const own: Pane = { id, tabs: [tab], front: tab }
  const split = (pane: Pane): Layout | undefined => {
    const left = without(pane, tab)
    const rest =
      pane.id === beside && blank !== undefined ? { ...left, tabs: [...left.tabs, blank], front: blank } : left
    if (pane.id !== beside) return rest.tabs.length > 0 ? rest : undefined
    if (rest.tabs.length === 0) return pane
    const isFirst = side === "left" || side === "top"
    return { across: side === "left" || side === "right", share: 0.5, parts: isFirst ? [own, rest] : [rest, own] }
  }
  const { layout, below } = everyPane(now, takeFrom(tab), split)
  if (!layout || !panesOf(layout).includes(own)) return now
  return { layout, used: id, ...(below && { below }) }
}

/** The part of the height that the pane under the chat has at first. */
export const BELOW_SHARE = 0.35

/** The tab goes under the chat: to the pane there, or to a new one. */
export function moveBelow(now: Arrangement, tab: string): Arrangement {
  if (now.below) return moveOver(now, tab, now.below.pane.id)
  const id = newId(now)
  const pane: Pane = { id, tabs: [tab], front: tab }
  const { layout } = everyPane(now, takeFrom(tab))
  const empty: Pane = { id: panesOf(now.layout)[0]!.id, tabs: [], front: undefined }
  return { layout: layout ?? empty, used: id, below: { pane, share: BELOW_SHARE } }
}

/** The tab goes to the end of another pane, and is in front there. */
export function moveOver(now: Arrangement, tab: string, to: number): Arrangement {
  const { layout, below } = everyPane(now, (pane) => {
    const { tabs, front } = without(pane, tab)
    if (pane.id === to) return { ...pane, tabs: [...tabs, tab], front: tab }
    return tabs.length > 0 ? { ...pane, tabs, front } : undefined
  })
  return { layout: layout ?? now.layout, used: to, ...(below && { below }) }
}

/** What is in front in each pane once these close. */
export const afterClosing = (
  now: Arrangement,
  closing: readonly string[],
  recent: readonly string[] = [],
): Arrangement => {
  const change = (pane: Pane) => ({ ...pane, front: nextTab(pane.tabs, pane.front, closing, recent) })
  const { layout, below } = everyPane(now, change)
  return { layout: layout ?? now.layout, used: now.used, ...(below && { below }) }
}

/** The split at `path` with another share. */
export function resize(layout: Layout, path: Path, share: number): Layout {
  if (!isSplit(layout)) return layout
  const [at, ...rest] = path
  if (at === undefined) return { ...layout, share }
  const [first, second] = layout.parts
  return { ...layout, parts: at === 0 ? [resize(first, rest, share), second] : [first, resize(second, rest, share)] }
}

const SIDES: Side[] = ["left", "right", "top", "bottom"]
/** How many panes there is room for, side by side and one above the other. */
type Room = { columns: number; rows: number }

/** Without room for them side by side, they stand one above the other until there is. */
export const fitted = (layout: Layout, { columns }: Room): Layout =>
  countOf(layout, true) > columns ? stacked(layout) : layout

/** Without room under the chat, that pane stands under the others, or for them. */
export const foldedIn = ({ layout, below }: Arrangement): Layout => {
  if (!below) return layout
  if (isOnlyBelow({ layout, used: 0, below })) return below.pane
  return { across: false, share: 1 - below.share, parts: [layout, below.pane] }
}

/** Where the tab can get a pane of its own beside this one. */
export const sidesFor = (now: Arrangement, tab: string, pane: number, { columns, rows }: Room): Side[] =>
  // The one under the chat is low already.
  (pane === now.below?.pane.id ? [] : SIDES).filter((side) => {
    const next = splitOff(now, tab, pane, side, "blank").layout
    if (panesOf(next).length > MOST_PANES) return false
    const fits = countOf(next, true) <= columns
    if (!fits && (side === "left" || side === "right")) return false
    return countOf(fits ? next : stacked(next), false) <= rows
  })

/** The pane in the upper right corner. */
export const inCorner = (layout: Layout): number =>
  isSplit(layout) ? inCorner(layout.parts[layout.across ? 1 : 0]) : layout.id

type Box = { left: number; top: number; width: number; height: number }

/** The edge a tab is held at, over what a pane shows. In the middle there is none. */
export function sideAt(point: { x: number; y: number }, box: Box, sides: readonly Side[]): Side | undefined {
  const x = (point.x - box.left) / box.width
  const y = (point.y - box.top) / box.height
  if (Math.min(x, y, 1 - x, 1 - y) < 0) return undefined
  const from = { left: x, right: 1 - x, top: y, bottom: 1 - y }
  const nearest = sides.toSorted((a, b) => from[a] - from[b])[0]
  return nearest && from[nearest] < 1 / 3 ? nearest : undefined
}

function readLayout(value: unknown): Layout | undefined {
  const { parts, across, share, id, tabs, front } = (value ?? {}) as Partial<Record<keyof Split | keyof Pane, unknown>>
  if (Array.isArray(parts)) {
    const [first, second] = [readLayout(parts[0]), readLayout(parts[1])]
    if (!first || !second || typeof share !== "number") return undefined
    return { across: across === true, share, parts: [first, second] }
  }
  if (typeof id !== "number" || !Array.isArray(tabs) || !tabs.every((tab) => typeof tab === "string")) return undefined
  return { id, tabs, front: typeof front === "string" ? front : undefined }
}

/** What was saved, if it is one. */
export function readArrangement(value: unknown): Arrangement | undefined {
  const { layout, used, below } = (value ?? {}) as Partial<Record<keyof Arrangement, unknown>>
  const read = readLayout(layout)
  if (!read || typeof used !== "number") return undefined
  const { pane, share } = (below ?? {}) as { pane?: unknown; share?: unknown }
  const under = readLayout(pane)
  const isRead = under && !isSplit(under) && under.tabs.length > 0 && typeof share === "number"
  return { layout: read, used, ...(isRead && { below: { pane: under, share } }) }
}
