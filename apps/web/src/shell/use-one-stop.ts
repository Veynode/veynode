import { type FocusEvent, type KeyboardEvent, useRef, useState } from "react"

const KEYS: Record<"x" | "y", Record<string, number>> = {
  x: { ArrowLeft: -1, ArrowRight: 1 },
  y: { ArrowUp: -1, ArrowDown: 1 },
}

const buttonsOf = (row: HTMLElement) =>
  [...row.querySelectorAll<HTMLButtonElement>("button:enabled")].filter((one) => one.checkVisibility())

/**
 * Buttons in a row (`x`) or one under the other (`y`) that the Tab key stops at only once: at the one that is current,
 * and from there the arrows go on. For what is around them. The buttons themselves have `tabIndex={-1}`.
 */
export function useOneStop(way: "x" | "y") {
  const [isIn, setIsIn] = useState(false)
  /** Between two buttons, which is no way to them. */
  const isPressed = useRef(false)
  return {
    // With the focus in it Shift+Tab is to leave, and not to come back to this.
    tabIndex: isIn ? -1 : 0,
    onPointerDown: () => {
      isPressed.current = true
    },
    onPointerUp: () => {
      isPressed.current = false
    },
    onFocus: (e: FocusEvent<HTMLElement>) => {
      const row = e.currentTarget
      // A menu of one of them is elsewhere in the page.
      if (!row.contains(e.target)) return
      const byPress = isPressed.current
      isPressed.current = false
      if (e.target !== row) return setIsIn(true)
      if (byPress) return
      const all = buttonsOf(row)
      const current = all.find((one) => one.matches('[aria-current], [aria-pressed="true"]'))
      ;(current ?? all[0])?.focus()
    },
    onBlur: (e: FocusEvent<HTMLElement>) => {
      if (!e.currentTarget.contains(e.relatedTarget)) setIsIn(false)
    },
    onKeyDown: (e: KeyboardEvent<HTMLElement>) => {
      if (e.shiftKey || e.altKey || e.ctrlKey || e.metaKey || !e.currentTarget.contains(e.target as Node)) return
      const all = buttonsOf(e.currentTarget)
      const at = all.indexOf(document.activeElement as HTMLButtonElement)
      const by = KEYS[way][e.key]
      const to =
        e.key === "Home"
          ? 0
          : e.key === "End"
            ? all.length - 1
            : by && Math.max(0, Math.min(all.length - 1, at < 0 ? 0 : at + by))
      if (to === undefined) return
      e.preventDefault()
      all[to]?.focus({ focusVisible: true } as FocusOptions)
    },
  }
}
