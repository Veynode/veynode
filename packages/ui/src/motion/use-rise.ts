import { type RefObject, useLayoutEffect, useRef } from "react"

import { rise } from "./signals"

/** What a live line said that goes in this very commit: another one may come in its place. */
let gone: string | undefined

/**
 * For the element with the words of a line that says what goes on: other words rise into the place of the last ones.
 * `live`: it says what goes on now, as one line at a time does. So its words also rise when it takes the place of another
 * such line. The same words move as well when it is live no more.
 */
export function useRise(words: string, live = false): RefObject<HTMLSpanElement | null> {
  const place = useRef<HTMLSpanElement>(null)
  const last = useRef<{ words: string; live: boolean }>(undefined)
  useLayoutEffect(() => {
    const was = last.current ?? (live && gone !== undefined ? { words: gone, live } : undefined)
    last.current = { words, live }
    if (was && (was.words !== words || was.live !== live) && place.current) rise(place.current)
  }, [words, live])
  useLayoutEffect(
    () => () => {
      if (last.current?.live) {
        gone = last.current.words
        queueMicrotask(() => (gone = undefined))
      }
      last.current = undefined
    },
    [],
  )
  return place
}
