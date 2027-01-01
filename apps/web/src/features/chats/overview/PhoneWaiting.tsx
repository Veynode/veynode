import { type RefObject, useEffect, useState } from "react"

import { Waiting } from "./Waiting"
import "./overview.css"

/** So far the list is scrolled when its own rows, with their buttons, are what the person looks at. */
const AWAY_PX = 120

/** What an agent asks, over the icons at the foot of a phone's list, while that is at its top. */
export function PhoneWaiting({ list }: { list: RefObject<HTMLElement | null> }) {
  const [isAway, setAway] = useState(false)
  useEffect(() => {
    const scroller = list.current
    if (!scroller) return
    const look = () => setAway(scroller.scrollTop > AWAY_PX)
    look()
    scroller.addEventListener("scroll", look, { passive: true })
    return () => scroller.removeEventListener("scroll", look)
  }, [list])
  return <Waiting floats isAway={isAway} />
}
