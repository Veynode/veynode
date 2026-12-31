import { type RefObject, useEffect, useEffectEvent } from "react"

// Out here: React Compiler skips a function with an `import()` in it.
const loadSwipe = () => import("./sidebar-swipe")

/** Has the list follow a finger (sidebar-swipe.ts). Not in the first script: only wide screens that are touched need it. */
export function useSidebarSwipe(
  frame: RefObject<HTMLElement | null>,
  {
    active,
    isOver,
    open,
    onOpenChange,
  }: { active: boolean; isOver: boolean; open: boolean; onOpenChange: (open: boolean) => void },
) {
  const isOpen = useEffectEvent(() => open)
  const change = useEffectEvent(onOpenChange)
  useEffect(() => {
    const el = frame.current
    if (!active || !el) return
    let stop: (() => void) | undefined
    let isGone = false
    loadSwipe().then(
      ({ followSwipe }) => {
        if (!isGone) stop = followSwipe(el, { isOver, isOpen: () => isOpen(), change: (next) => change(next) })
      },
      () => {}, // no network: the button does it too
    )
    return () => {
      isGone = true
      stop?.()
    }
  }, [active, isOver, frame])
}
