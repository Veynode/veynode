import { useAtomValue } from "jotai"

import { useTablet } from "../../../shell/pad/use-tablet"
import type { LivePage } from "./page"
import { type Size, sizesAtom, within } from "./sizes"
import { usePageView } from "./use-page"

/**
 * The size a page is shown in. Undefined: as large as there is room. `asks`: it has the one it had on a computer, and
 * the person has not said yet whether it is to stay so. `pads`: fingers have a trackpad for it.
 */
export function useSize(
  page: LivePage,
  tabId: string,
  { isHere, isTools = false, isPicking }: { isHere: boolean; isTools?: boolean | undefined; isPicking: boolean },
): { size: Size | undefined; isOpen: boolean; asks: boolean; pads: boolean } {
  const sizes = useAtomValue(sizesAtom)
  const { stood } = usePageView(page)
  // On a tablet it is large enough for fingers as it is.
  const isTablet = useTablet()
  const isTouched = matchMedia("(pointer: coarse)").matches
  const isOpen = !isHere && !isTools && !(tabId in sizes)
  const asks = isOpen && isTouched && stood !== undefined
  const size = asks ? { width: within(stood.width), height: within(stood.height), mobile: false } : sizes[tabId]
  const pads = !isHere && isTouched && !isTablet && size?.mobile === false && !isPicking
  return { size, isOpen, asks, pads }
}
