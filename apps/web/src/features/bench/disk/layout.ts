import { atom, type WritableAtom } from "jotai"

import { oneOf, savedAtom } from "../../../shell/use-saved"
import { type Order, orderOf, type View, VIEWS } from "./where"

/** How a tab shows its files. */
export type Layout = { view: View; order: Order; foldersFirst: boolean; showsHidden: boolean }

function layoutOf(saved: unknown): Layout {
  const { view, order, foldersFirst, showsHidden } = (saved ?? {}) as Record<string, unknown>
  return {
    view: oneOf(VIEWS)(view),
    order: orderOf(order),
    foldersFirst: foldersFirst !== false,
    showsHidden: showsHidden === true,
  }
}

const viewAtom = savedAtom("disk-view", oneOf(VIEWS))
const orderAtom = savedAtom("disk-order", orderOf)
const foldersFirstAtom = savedAtom("disk-folders-first", (saved) => saved !== false)
const showsHiddenAtom = savedAtom("disk-hidden", (saved) => saved === true)
/** What was chosen last, in any tab: a new one begins with it. */
const lastAtom = atom(
  (get): Layout => ({
    view: get(viewAtom),
    order: get(orderAtom),
    foldersFirst: get(foldersFirstAtom),
    showsHidden: get(showsHiddenAtom),
  }),
  (_get, set, { view, order, foldersFirst, showsHidden }: Layout) => {
    set(viewAtom, view)
    set(orderAtom, order)
    set(foldersFirstAtom, foldersFirst)
    set(showsHiddenAtom, showsHidden)
  },
)
/** So many tabs are remembered, those changed last. */
const MOST = 50
const tabsAtom = savedAtom("disk-tabs", (saved) =>
  (Array.isArray(saved) ? (saved as unknown[]) : []).flatMap((one) =>
    Array.isArray(one) && typeof one[0] === "string" ? [[one[0], layoutOf(one[1])] as const] : [],
  ),
)

const made = new Map<string, WritableAtom<Layout, [Partial<Layout>], void>>()

/**
 * How one tab shows its files. Setting nothing keeps it as it is now, whatever is chosen in other tabs later. Without a
 * tab it is what was chosen last.
 */
export function layoutAtom(tab: string) {
  let one = made.get(tab)
  if (!one) {
    one = atom(
      (get) => get(tabsAtom).find(([key]) => key === tab)?.[1] ?? get(lastAtom),
      (get, set, change: Partial<Layout>) => {
        const all = get(tabsAtom)
        const kept = all.find(([key]) => key === tab)?.[1]
        const isChange = Object.keys(change).length > 0
        if (!isChange && (kept || !tab)) return
        const next = { ...(kept ?? get(lastAtom)), ...change }
        if (tab) set(tabsAtom, [...all.filter(([key]) => key !== tab), [tab, next] as const].slice(-MOST))
        if (isChange) set(lastAtom, next)
      },
    )
    made.set(tab, one)
  }
  return one
}
