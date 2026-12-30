import { useMediaQuery, useSidebar } from "@veynode/ui"
import { useMode, useStackState } from "@veynode/navigation/react"
import { atom, useAtom, useSetAtom } from "jotai"
import { useEffect } from "react"

import { orElse, savedAtom } from "./use-saved"

const sidebarOpenAtom = savedAtom("sidebar-open", orElse<boolean>(true))
/** Over the page it is there for a moment, not from one time to the next. */
const overPageAtom = atom(false)

/** For a finger the sidebar goes away whole; with a mouse it folds to its icons. app.css asks the same. */
export const useTouched = () => useMediaQuery("(pointer: coarse)")
/** A narrow window, or a small iPad held upright, has no room for the list and a page beside each other: the list comes over the page. */
export const useListOverPage = () => useMediaQuery("(pointer: coarse) and (width < 880px)")

/** Whether the sidebar of a wide screen is open. */
export function useSidebarOpen() {
  const isOver = useListOverPage()
  const isWide = useMode() === "split"
  const setOverPage = useSetAtom(overPageAtom)
  const page = useStackState().stack.findLast(({ route }) => route.slot === "main")?.key
  // It was opened to go somewhere. And in another window, or after a turn, it is not to come back by itself.
  useEffect(() => {
    if (isOver && isWide) return () => setOverPage(false)
  }, [isOver, isWide, page, setOverPage])
  return useAtom(isOver ? overPageAtom : sidebarOpenAtom)
}

/** Whether only the icons of the sidebar are there. */
export function useSidebarFolded(): boolean {
  const wide = useMode() === "split"
  const isTouched = useTouched()
  return useSidebar().state === "collapsed" && wide && !isTouched
}
