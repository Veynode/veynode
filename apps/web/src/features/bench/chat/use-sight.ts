import { usePage } from "@veynode/navigation/react"
import { useSetAtom } from "jotai"
import { type RefObject, useEffect, useState } from "react"

import { seeAtom } from "./watched-cards"

/** So much of a card has to be there for the person to see what goes on in it. */
const SEEN = 0.25
const WATCHED = { threshold: [0, SEEN] }

/** Whether the person sees the card: only then it is live, and nothing else says that the agent uses this. */
export function useSight(box: RefObject<HTMLElement | null>, id: string): boolean {
  const { active } = usePage()
  const [isNear, setNear] = useState(false)
  const [isAwake, setAwake] = useState(() => !document.hidden)
  const see = useSetAtom(seeAtom)
  useEffect(() => {
    const watch = new IntersectionObserver((looks) => {
      const isIn = (looks.at(-1)?.intersectionRatio ?? 0) >= SEEN
      setNear(isIn)
      see(id, isIn)
    }, WATCHED)
    watch.observe(box.current!)
    return () => {
      watch.disconnect()
      see(id, false)
    }
  }, [box, id, see])
  useEffect(() => {
    const wake = () => setAwake(!document.hidden)
    document.addEventListener("visibilitychange", wake)
    return () => document.removeEventListener("visibilitychange", wake)
  }, [])
  return active && isNear && isAwake
}
