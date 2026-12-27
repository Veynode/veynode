import { atom, useSetAtom } from "jotai"
import { type RefObject, useEffect } from "react"

/** So much of an App has to be there for the person to see what goes on in it. */
const SEEN = 0.25
const WATCHED = { threshold: [0, SEEN] }

/** The Apps that run in a talk and are seen there, by their ids: nothing else has to say that the agent uses one. */
export const inSightAtom = atom<Partial<Record<string, boolean>>>({})

export function useSight(box: RefObject<HTMLElement | null>, id: string): void {
  const setInSight = useSetAtom(inSightAtom)
  useEffect(() => {
    const see = (sees: boolean) => setInSight((now) => (now[id] === sees ? now : { ...now, [id]: sees }))
    const watch = new IntersectionObserver((looks) => see((looks.at(-1)?.intersectionRatio ?? 0) >= SEEN), WATCHED)
    watch.observe(box.current!)
    return () => {
      watch.disconnect()
      see(false)
    }
  }, [box, id, setInSight])
}
