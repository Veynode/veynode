import { type RefObject, useLayoutEffect, useState } from "react"

import { lineWidth } from "./use-composer-stacked"

/** In the field: what is around the words, and the button that takes them. */
const BESIDE = 60
/** A field as wide as this shows as many of the words as the line over a phone's composer would. */
const WIDE = 320

/** Whether the words that are offered stand in the empty field: it is wide, or all of them are to be seen on its one line. */
export function useOfferFits(editor: RefObject<HTMLTextAreaElement | null>, offer: string | undefined) {
  const [fits, setFits] = useState(true)
  useLayoutEffect(() => {
    const field = editor.current
    if (!field || offer === undefined) return
    const measure = () => setFits(field.clientWidth >= WIDE || lineWidth(field, offer) <= field.clientWidth - BESIDE)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(field)
    return () => observer.disconnect()
  }, [editor, offer])
  return fits
}
