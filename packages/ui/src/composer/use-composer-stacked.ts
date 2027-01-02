import { useLayoutEffect, useRef, useState, type RefObject } from "react"

import { transitions } from "../motion"
import { grow, hideCaret, keepInside, moveStart, startOf, stopGrowing } from "./grow"

/** Of the words, without the field's padding. */
const MOST = 148
/** A few pictures, in milliseconds. */
const CARET_LATE = 60

/** Explicit lines still take this much room even if none wrap. */
function fillsHeight(text: string, look: CSSStyleDeclaration, height: number) {
  const line = parseFloat(look.lineHeight)
  if (!Number.isInteger(line) || line <= 0) return false
  let needed = parseFloat(look.paddingTop) + parseFloat(look.paddingBottom) + line
  let end = -1
  while (needed < height) {
    end = text.indexOf("\n", end + 1)
    if (end === -1) return false
    needed += line
  }
  return needed >= height
}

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
  // A window that is resized or a phone that is turned wraps the words anew. By how much it is wider than at first: so the
  // first width, which the observer tells as well, draws nothing again and ends no glide.
  const [wider, setWider] = useState(0)
  useLayoutEffect(() => {
    const words = editorRef.current
    if (!words) return
    const first = words.clientWidth
    const observer = new ResizeObserver(() => setWider(words.clientWidth - first))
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
    const from = words.offsetHeight
    const { height } = words.style
    // Only collapse when the field might shrink. At minimum height or with overflowing text,
    // scrollHeight already gives the measurement without a second layout.
    const place = words.parentElement!
    const look = getComputedStyle(words)
    const minimum = parseFloat(look.minHeight)
    const written = words.value
    const current = words.clientHeight
    const collapse = current > minimum && words.scrollHeight <= current && !fillsHeight(written, look, current)
    if (collapse) {
      // Hold the surrounding height so a page that scrolls keeps its place.
      place.style.minHeight = `${place.offsetHeight}px`
      words.style.height = "auto"
    }
    let next = stacked
    if (!stacked) {
      pillWidth.current = words.clientWidth
      next = written !== "" && (text.includes("\n") || words.scrollHeight > minimum + 1)
      if (next) stackedAt.current = written.length
    } else if (!written) {
      next = false
    } else if (written.length < stackedAt.current && !text.includes("\n")) {
      next = lineWidth(words) >= pillWidth.current - 28
    }
    if (next !== stacked) {
      stopGrowing(words)
      if (collapse) words.style.height = height // start the move from the shape as it is seen
      hideCaret(words, transitions.morph.duration * 1000) // it would be where the words will be, or were
      start.current = startOf(words)
      if (collapse) place.style.minHeight = ""
      setStacked(next)
      return
    }
    const { paddingTop, paddingBottom } = look
    const most = MOST + parseFloat(paddingTop) + parseFloat(paddingBottom)
    const now = Math.min(words.scrollHeight, most)
    if (collapse || height !== `${now}px`) words.style.height = `${now}px`
    const before = fitted.current
    fitted.current = { text, stacked }
    // The other shape is Motion's, and a window that is resized has it at once.
    // Finish measuring before cancelling the old glide. Its margin moves the field without resizing it.
    const resize = stacked && before?.stacked && before.text !== text
    const to = resize ? words.offsetHeight : from
    const glide = stopGrowing(words)
    if (resize) grow(words, to - from - (glide?.offset ?? 0), to - from + (glide?.lower ?? 0), glide?.rest)
    if (collapse) place.style.minHeight = "" // only now: a glide begins as high as the field was
    // With a line gone, a caret that comes to stand after a character gets there a picture or more late.
    if (now < parseFloat(height) && written[words.selectionStart - 1] !== "\n") hideCaret(words, CARET_LATE)
  }, [editorRef, text, stacked, wider])

  return stacked
}
