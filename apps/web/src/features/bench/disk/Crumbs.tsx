import { ChevronRightIcon } from "lucide-react"
import { Fragment, useLayoutEffect, useRef } from "react"

import { type Place, placeKey } from "../../../data/nodes"
import { ComputerIcon } from "../../../shell/ComputerIcon"
import { dropsAt } from "./held"
import { wayTo } from "./where"

/** Where its beginning is scrolled away it fades, and no word is cut through. */
const fade = (line: HTMLElement) => line.toggleAttribute("data-cut", line.scrollLeft > 0)

/** The way to the folder, each part of which can be gone to and dropped on. */
export function Crumbs({
  place,
  path,
  home,
  onGo,
}: {
  place: Place
  path: string
  home: string | undefined
  onGo: (to: { place: Place; path: string }) => void
}) {
  const line = useRef<HTMLElement>(null)
  const way = wayTo(path, home, place.name)
  // The end is what the person looks for, where there is no room for all.
  useLayoutEffect(() => {
    const el = line.current
    if (!el) return
    const toEnd = () => {
      el.scrollLeft = el.scrollWidth
      fade(el)
    }
    toEnd()
    const sizes = new ResizeObserver(toEnd)
    sizes.observe(el)
    return () => sizes.disconnect()
  }, [path, place.name])
  return (
    <nav
      ref={line}
      data-part="crumbs"
      data-scrolls-aside=""
      aria-label="Folder"
      onScroll={(e) => fade(e.currentTarget)}
    >
      {way.map((part, i) => (
        <Fragment key={part.path}>
          {i > 0 && <ChevronRightIcon aria-hidden />}
          <button
            type="button"
            aria-current={i === way.length - 1 ? "location" : undefined}
            onClick={() => onGo({ place, path: part.path })}
            {...dropsAt({ on: placeKey(place), path: part.path }, "row", "click")}
          >
            {i === 0 && (
              <span data-part="own">
                <ComputerIcon place={place} size={20} />
              </span>
            )}
            {part.name}
          </button>
        </Fragment>
      ))}
    </nav>
  )
}
