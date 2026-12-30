import { useCallback, useState } from "react"

/** An iPhone's bar at the foot takes 34px. Under a tablet, a phone lying on its side and Android it is 24px at most. */
const DEEP = 28

/** Safari lays its own bar over an iPhone's: the page is told of no inset there, and the foot is as deep to the eye. */
const underSafarisBar = () => /iPhone/.test(navigator.userAgent) && !("standalone" in navigator && navigator.standalone)

/**
 * Whether there is much room at the foot of the screen. CSS cannot choose a look by the size of an inset, so the element
 * that takes the ref is as high as it, and is measured. Not by what the keyboard leaves of it.
 */
export function useDeepFoot() {
  const [deep, setDeep] = useState(false)
  const ref = useCallback((probe: HTMLElement | null) => {
    if (!probe) return
    const observer = new ResizeObserver(() => setDeep(probe.offsetHeight >= DEEP || underSafarisBar()))
    observer.observe(probe)
    return () => observer.disconnect()
  }, [])
  return [ref, deep] as const
}
