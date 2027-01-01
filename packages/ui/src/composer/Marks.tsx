import { type CSSProperties, type ReactNode, type RefObject, useLayoutEffect, useRef, useState } from "react"

import { createMirror, type Mirror, placesOf, type Span } from "./places"

/** A name in the words that begins with a sign, and the icon that is drawn over the sign. Without one the sign stays. */
export type Mark = Span & { icon?: ReactNode; tint?: string | undefined }

type Props = { editor: RefObject<HTMLTextAreaElement | null>; text: string; marks: Mark[] }

type Drawn = { sign: DOMRect; lines: DOMRect[]; icon: ReactNode; tint?: string | undefined }

const boxOf = ({ x, y, width, height }: DOMRect, tint?: string): CSSProperties => ({
  left: x,
  top: y,
  width,
  height,
  ...(tint && { "--mark-tint": tint }),
})

const follow = (field: HTMLTextAreaElement, ...layers: (HTMLElement | null)[]) => {
  for (const layer of layers) if (layer) layer.style.transform = `translateY(${-field.scrollTop}px)`
}

/**
 * Names in the field as `Mention` draws them: a field can have no pictures, so their ground lies under its words and the
 * icons over them. The words stay the field's own.
 */
export function Marks({ editor, text, marks }: Props) {
  const [drawn, setDrawn] = useState<Drawn[]>([])
  const under = useRef<HTMLDivElement>(null)
  const over = useRef<HTMLDivElement>(null)
  const draw = useRef(() => {})
  const mirror = useRef<Mirror>(undefined)
  useLayoutEffect(() => {
    const field = editor.current
    if (!field) return
    const copy = createMirror(field, () => draw.current())
    const scroll = () => follow(field, under.current, over.current)
    field.addEventListener("scroll", scroll, { passive: true })
    mirror.current = copy
    return () => {
      mirror.current = undefined
      field.removeEventListener("scroll", scroll)
      copy.dispose()
    }
  }, [editor])
  useLayoutEffect(() => {
    draw.current = () => {
      const field = editor.current
      if (!field) return
      // The names, and then their signs: all in one go, as each time the words are set once more for it.
      const spans = marks.map(({ from, to }) => ({ from, to }))
      for (const { from, icon } of marks) if (icon) spans.push({ from, to: from + 1 })
      const places = placesOf(spans, field, mirror.current)
      let next = marks.length
      // The icons and the grounds are measured by the size of the words.
      const size = getComputedStyle(field).fontSize
      for (const layer of [under.current, over.current]) if (layer) layer.style.fontSize = size
      setDrawn(
        marks.flatMap(({ icon, tint }, i) => {
          const sign = places[icon ? next++ : i]?.[0]
          return sign ? [{ sign, lines: places[i]!, icon, tint }] : []
        }),
      )
      follow(field, under.current, over.current)
    }
    draw.current()
    // The field may still move after this without saying so, as when its last line goes.
    const frame = requestAnimationFrame(() => {
      if (editor.current) follow(editor.current, under.current, over.current)
    })
    return () => cancelAnimationFrame(frame)
  }, [editor, text, marks])
  return (
    <>
      <div data-slot="composer-marks" data-under="" aria-hidden>
        <div ref={under}>
          {drawn.flatMap(({ lines, tint }, i) =>
            lines.map((line, j) => (
              <span
                key={`${i} ${j}`}
                data-slot="composer-mark"
                data-tinted={tint ? "" : undefined}
                style={boxOf(line, tint)}
              />
            )),
          )}
        </div>
      </div>
      <div data-slot="composer-marks" aria-hidden>
        <div ref={over}>
          {drawn.map(
            ({ sign, icon, tint }, i) =>
              icon && (
                <span
                  key={i}
                  data-slot="composer-mark-icon"
                  data-tinted={tint ? "" : undefined}
                  style={boxOf(sign, tint)}
                >
                  {icon}
                </span>
              ),
          )}
        </div>
      </div>
    </>
  )
}
