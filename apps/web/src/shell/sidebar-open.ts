import { BOOK, sidebarSize, useMediaQuery } from "@veynode/ui"
import { useMode, useOfStack } from "@veynode/navigation/react"
import { atom, useAtom, useSetAtom } from "jotai"
import { useEffect } from "react"

import { isBench } from "../navigation"
import { isApart } from "../data/apart"
import { nodes, useOfNodes } from "../data/node"
import { orElse, savedAtom } from "./use-saved"

/** What is chosen in a window for one tab is not for the others. */
const sidebarOpenAtom = isApart ? atom(false) : savedAtom("sidebar-open", orElse<boolean>(true))
/** Over the page it is there for a moment, not from one time to the next. */
const overPageAtom = atom(false)

/** A finger moves the list, and may push it away. */
export const useTouched = () => useMediaQuery("(pointer: coarse)")

/** What a chat and the bench beside it take, with the margin of their sheet (shell/Sheet.tsx). */
export const BENCH_BESIDE = 728

/**
 * The list comes over the page where there is no room for both: on a small iPad held upright or a narrow window with
 * touch, and with the bench open where not even the narrowest list has room beside the chat and it. What the person
 * chose is kept for when there is room again. On a screen folded like a book the chat and its bench have a half each.
 */
export function useListOverPage(): boolean {
  const isNarrow = useMediaQuery("(pointer: coarse) and (width < 880px)")
  const isTight = useMediaQuery(`(width < ${sidebarSize.min + BENCH_BESIDE}px)`)
  const isBook = useMediaQuery(BOOK)
  const bench = useOfStack(({ stack }) => stack.find(isBench)?.params.sessionId)
  const isBeside = useOfNodes(
    () =>
      isBook &&
      bench !== undefined &&
      !nodes.view().sessions.some(({ id, onlyTabs }) => id === bench && onlyTabs !== undefined),
  )
  return isBook ? isBeside : isNarrow || (isTight && bench !== undefined)
}

/** On a screen folded like a book the list has the left half, and stays there: without it the page would lie on the fold. */
export function useListStays(): boolean {
  const isBook = useMediaQuery(BOOK)
  const isOver = useListOverPage()
  return isBook && !isOver
}
const STAYS = [true, () => {}] as const

/** Whether the sidebar of a wide screen is open. */
export function useSidebarOpen() {
  const isOver = useListOverPage()
  const isWide = useMode() === "split"
  const setOverPage = useSetAtom(overPageAtom)
  const page = useOfStack(({ stack }) => stack.findLast(({ route }) => route.slot === "main")?.key)
  // It was opened to go somewhere. And in another window, or after a turn, it is not to come back by itself.
  useEffect(() => {
    if (isOver && isWide) return () => setOverPage(false)
  }, [isOver, isWide, page, setOverPage])
  const chosen = useAtom(isOver ? overPageAtom : sidebarOpenAtom)
  return useListStays() ? STAYS : chosen
}
