import { atom, type WritableAtom } from "jotai"

import { oneOf, savedAtom, savedBySession } from "../../../shell/use-saved"
import { tabIn } from "../tab-menu"
import { type Order, orderOf, type View, VIEWS } from "./where"

export const COLUMN = { usual: 220, least: 140, most: 640 }
export const PLACES = { usual: 216, least: 160, most: 400, rest: 400 }

type Display = { view: View; order: Order; foldersFirst: boolean; showsHidden: boolean }
export type Layout = Display & { places: number; column: number; widths: Partial<Record<string, number>> }

function displayOf(saved: unknown): Display {
  const { view, order, foldersFirst, showsHidden } = (saved ?? {}) as Record<string, unknown>
  return {
    view: oneOf(VIEWS)(view),
    order: orderOf(order),
    foldersFirst: foldersFirst !== false,
    showsHidden: showsHidden === true,
  }
}

const widthOf = (value: unknown, { least, most, usual }: typeof COLUMN) =>
  typeof value === "number" ? Math.min(most, Math.max(least, value)) : usual

function layoutOf(saved: unknown): Layout {
  const { column, places, widths } = (saved ?? {}) as Record<string, unknown>
  return {
    ...displayOf(saved),
    column: widthOf(column, COLUMN),
    places: widthOf(places, PLACES),
    widths:
      widths && typeof widths === "object" && !Array.isArray(widths)
        ? Object.fromEntries(Object.entries(widths).map(([path, width]) => [path, widthOf(width, COLUMN)]))
        : {},
  }
}

/** A new tab inherits the display choices of its session, with fresh widths. */
const displayAtom = savedBySession("disk-layouts", displayOf)
const MOST = 50
const tabsAtom = savedAtom("disk-tabs", (saved) =>
  (Array.isArray(saved) ? (saved as unknown[]) : []).flatMap((one) =>
    Array.isArray(one) && typeof one[0] === "string" ? [[one[0], layoutOf(one[1])] as const] : [],
  ),
)

const made = new Map<string, WritableAtom<Layout, [Partial<Layout>], void>>()

/** An empty change pins the initial layout so later edits in other tabs leave this one alone. */
export function layoutAtom(tab: string) {
  let one = made.get(tab)
  if (!one) {
    const display = displayAtom(tabIn(tab).sessionId)
    const initial = atom((get) => layoutOf(get(display)))
    one = atom(
      (get) => get(tabsAtom).find(([key]) => key === tab)?.[1] ?? get(initial),
      (get, set, change: Partial<Layout>) => {
        const all = get(tabsAtom)
        const kept = all.find(([key]) => key === tab)?.[1]
        if (!Object.keys(change).length && (kept || !tab)) return
        const next = { ...(kept ?? get(initial)), ...change }
        if (tab) set(tabsAtom, [...all.filter(([key]) => key !== tab), [tab, next] as const].slice(-MOST))
        // Changing one setting in an older tab must not undo the others chosen since.
        if ("view" in change || "order" in change || "foldersFirst" in change || "showsHidden" in change)
          set(display, displayOf({ ...get(display), ...change }))
      },
    )
    made.set(tab, one)
  }
  return one
}
