import { useCallback, useState } from "react"

/** Beside a notch or an island the status bar is higher than this. Without one, as on most Androids, it is far lower. */
const TALL = 40

/** What the last bar had. All of them have the same, and to measure one that has just come lays out its whole page. */
let last: boolean | undefined

/** Whether the title bar with this `ref` has much room kept clear above its line, for the clock and a notch or an island. */
export function useTallTop() {
  const [isTall, setTall] = useState(last ?? false)
  const ref = useCallback((bar: HTMLElement | null) => {
    if (!bar) return
    const measure = () => setTall((last = parseFloat(getComputedStyle(bar).paddingTop) >= TALL))
    if (last === undefined) measure()
    // That room is a part of its height, and changes when the phone is turned. It also tells of a new one, once the page
    // is laid out.
    const observer = new ResizeObserver(measure)
    observer.observe(bar, { box: "border-box" })
    return () => observer.disconnect()
  }, [])
  return { ref, isTall }
}
