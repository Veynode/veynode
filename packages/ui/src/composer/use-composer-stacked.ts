import { useLayoutEffect, useRef, useState, type RefObject } from "react"

import { transitions } from "../motion"
import { grow, hideCaret, keepInside, moveStart, startOf, stopGrowing } from "./grow"

/** Of the words, without the field's padding. */
const MOST = 148
/** A few pictures, in milliseconds. */
const CARET_LATE = 60

/** How wide the words would be on one line, in the editor's own font. */
export function lineWidth(words: HTMLTextAreaElement, text = words.value) {
  const ctx = document.createElement("canvas").getContext("2d")
  if (!ctx) return Number.POSITIVE_INFINITY
  ctx.font = getComputedStyle(words).font
  return ctx.measureText(text).width
}

/** What goes in with a new line. Of words that wrap iOS thinks nothing (measured on iOS 27.3). */
const NEW_LINE = /^insert(LineBreak|Paragraph|FromPaste)$/

/**
 * With a new line in the pill iOS moves the whole window, as that line would be under the keyboard: the field gets higher
 * only after that. So it is a line higher, upwards, for just that moment. No frame is drawn of it, and nothing around it
 * moves.
 */
function keepRoomForALine(words: HTMLTextAreaElement): () => void {
  let back: (() => void) | undefined
  const make = ({ inputType }: InputEvent) => {
    back?.()
    if (!NEW_LINE.test(inputType)) return
    const { height, marginTop } = words.style
    const line = getComputedStyle(words).lineHeight
    words.style.height = `${words.offsetHeight + parseFloat(line)}px`
    words.style.marginTop = `-${line}`
    const late = requestAnimationFrame(() => back?.()) // nothing was written after all
    back = () => {
      cancelAnimationFrame(late)
      back = undefined
      Object.assign(words.style, { height, marginTop })
    }
  }
  const done = () => back?.()
  words.addEventListener("beforeinput", make)
  words.addEventListener("input", done)
  return () => {
    done()
    words.removeEventListener("beforeinput", make)
    words.removeEventListener("input", done)
  }
}

/**
 * Whether the composer is "stacked": the words on a row of their own, the buttons on a second
 * row. The rule: stack once the words wrap or hold a new line; go back only when they are
 * shorter than when it stacked and fit the pill again.
 * The textarea also grows with its words here, up to ten lines, and the composer glides to that
 * height (`grow`). The movement between the two shapes is Motion's layout animation, in the Composer.
 */
export function useComposerStacked(editorRef: RefObject<HTMLTextAreaElement | null>, text: string) {
  const [stacked, setStacked] = useState(false)
  const pillWidth = useRef(0)
  const stackedAt = useRef(0)
  // A window that is resized or a phone that is turned wraps the words anew.
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    const words = editorRef.current
    if (!words) return
    // The observer says it too, a frame later, and would end a glide that has begun by then.
    setWidth(words.clientWidth)
    const observer = new ResizeObserver(() => setWidth(words.clientWidth))
    observer.observe(words)
    return () => observer.disconnect()
  }, [editorRef])

  useLayoutEffect(
    () => (stacked || !editorRef.current ? undefined : keepRoomForALine(editorRef.current)),
    [editorRef, stacked],
  )

  useLayoutEffect(
    () => (stacked && editorRef.current ? keepInside(editorRef.current) : undefined),
    [editorRef, stacked],
  )

  /** Where the words began in the shape before, until they have set off from there. */
  const start = useRef<ReturnType<typeof startOf>>(undefined)
  useLayoutEffect(() => {
    if (editorRef.current && start.current) moveStart(editorRef.current, start.current)
    start.current = undefined
  }, [editorRef, stacked])

  /** The words that the field was made as high as, and in which shape. */
  const fitted = useRef<{ text: string; stacked: boolean }>(undefined)
  useLayoutEffect(() => {
    const words = editorRef.current
    if (!words) return
    const seen = words.offsetHeight + stopGrowing(words)
    const { height } = words.style
    // The field is measured collapsed. What is around it keeps its height meanwhile, or a page that scrolls would lose
    // its place.
    const place = words.parentElement!
    place.style.minHeight = `${place.offsetHeight}px`
    const release = () => void (place.style.minHeight = "")
    words.style.height = "auto"
    const written = words.value
    let next = stacked
    if (!stacked) {
      pillWidth.current = words.clientWidth
      next =
        written !== "" &&
        (text.includes("\n") || words.scrollHeight > parseFloat(getComputedStyle(words).minHeight) + 1)
      if (next) stackedAt.current = written.length
    } else if (!written) {
      next = false
    } else if (written.length < stackedAt.current && !text.includes("\n")) {
      next = lineWidth(words) >= pillWidth.current - 28
    }
    if (next !== stacked) {
      words.style.height = height // the move to the other shape starts from this one as it is seen
      hideCaret(words, transitions.morph.duration * 1000) // it would be where the words will be, or were
      start.current = startOf(words)
      release()
      setStacked(next)
      return
    }
    const { paddingTop, paddingBottom } = getComputedStyle(words)
    const most = MOST + parseFloat(paddingTop) + parseFloat(paddingBottom)
    const now = Math.min(words.scrollHeight, most)
    words.style.height = `${now}px`
    const before = fitted.current
    fitted.current = { text, stacked }
    // The other shape is Motion's, and a window that is resized has it at once.
    if (stacked && before?.stacked && before.text !== text) grow(words, words.offsetHeight - seen)
    release() // only now: a glide begins as high as the field was
    // With a line gone, a caret that comes to stand after a character gets there a picture or more late.
    if (now < parseFloat(height) && written[words.selectionStart - 1] !== "\n") hideCaret(words, CARET_LATE)
  }, [editorRef, text, stacked, width])

  return stacked
}
