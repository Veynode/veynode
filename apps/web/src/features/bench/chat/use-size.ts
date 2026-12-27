import { type RefObject, useEffect, useState } from "react"

export type Size = { width: number; height: number }

/** How large it is drawn, in px. */
export function useSize(of: RefObject<HTMLElement | null>): Size | undefined {
  const [size, setSize] = useState<Size>()
  useEffect(() => {
    const watch = new ResizeObserver(([entry]) => {
      // A page under another one has none, and is as it was when it is back.
      if (entry && entry.contentRect.width > 0) setSize(entry.contentRect)
    })
    watch.observe(of.current!)
    return () => watch.disconnect()
  }, [of])
  return size
}
