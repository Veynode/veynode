import { type RefObject, useLayoutEffect, useMemo, useRef } from "react"

import { createMirror, placesOf } from "./places"

/**
 * Lets words in the field shine as `Shine` does. The field draws them itself: all its words are cut out of its ground,
 * which is as dark as they are, and under those has the colours. So the caret, what is selected and what an input method
 * writes stay the browser's. A field that scrolls has none of it: Chrome and Safari cut the words out in different places
 * then, and each is wrong in the other's way.
 */
export function useShine(editorRef: RefObject<HTMLTextAreaElement | null>, text: string, words: RegExp | undefined) {
  const active = useMemo(() => (words && text.search(words) >= 0 ? words : undefined), [words, text])
  const draw = useRef<() => void>(undefined)
  useLayoutEffect(() => {
    const field = editorRef.current
    if (!field || !active) return
    const { style } = field
    let drawn: DOMRect[][] | undefined
    const clear = () => {
      if (!drawn) return
      drawn = undefined
      field.removeAttribute("data-shines")
      style.backgroundImage = style.backgroundSize = style.backgroundPosition = ""
    }
    const paint = () => {
      if (field.scrollHeight > field.clientHeight) return clear()
      const spans = Array.from(field.value.matchAll(active), ({ 0: word, index }) => ({
        from: index,
        to: index + word.length,
      }))
      const boxes = placesOf(spans, field, mirror)
      if (boxes === drawn) return
      const places = boxes.flat()
      if (places.length === 0) return clear()
      const each = (one: (place: DOMRect) => string, ground: string) => [...places.map(one), ground].join(", ")
      style.backgroundImage = each(() => "var(--shine)", "linear-gradient(var(--foreground), var(--foreground))")
      style.backgroundSize = each(({ width, height }) => `${width}px ${height}px`, "100% 100%")
      style.backgroundPosition = each(({ x, y }) => `${x}px ${y}px`, "0 0")
      if (!drawn) field.setAttribute("data-shines", "")
      drawn = boxes
    }
    const mirror = createMirror(field, paint)
    draw.current = paint
    return () => {
      mirror.dispose()
      draw.current = undefined
      clear()
    }
  }, [editorRef, active])
  // Reconnecting the observer on each key would measure every word a second time.
  useLayoutEffect(() => draw.current?.(), [editorRef, active, text])
}
