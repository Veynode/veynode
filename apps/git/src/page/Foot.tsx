import { type ReactNode, useLayoutEffect, useRef } from "react"

/** Floats over the files, which run on under it. `givesWay`: a line is written about, which needs a low page for itself. */
export function Foot({ children, givesWay }: { children: ReactNode; givesWay: boolean }) {
  const box = useRef<HTMLDivElement>(null)
  // It grows with the message. What stays clear of it has to know how high it is.
  useLayoutEffect(() => {
    const element = box.current!
    const { style } = document.documentElement
    const tell = () => style.setProperty("--foot", `${element.offsetHeight}px`)
    tell()
    const watch = new ResizeObserver(tell)
    watch.observe(element)
    return () => {
      watch.disconnect()
      style.removeProperty("--foot")
    }
  }, [])
  return (
    // What is under it shows below it too, down to the edge of the screen. Without an inset that would be a strip of
    // half a line: then it is covered.
    <div
      data-gives-way={givesWay ? "" : undefined}
      className="sticky bottom-0 z-10 mt-auto before:absolute before:inset-x-0 before:-bottom-3 before:h-[clamp(0px,(12px-var(--inset-bottom))*99,34px)] before:bg-background"
    >
      <div ref={box} data-foot className="relative flex flex-col divide-y rounded-2xl bg-(--raised) shadow-md">
        {children}
      </div>
    </div>
  )
}
