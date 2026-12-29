import { useLayoutEffect, useRef, useState, type RefObject } from "react"

import { transitions } from "../motion"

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

/** iOS draws the caret itself, and not always where the words are: it is gone for so many milliseconds. */
const hideCaret = (words: HTMLTextAreaElement, duration: number) =>
  words.animate({ caretColor: ["transparent", "transparent"] }, duration)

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
 * The textarea also grows with its words here, up to ten lines. The movement between the two
 * shapes is Motion's layout animation, in the Composer.
 */
export function useComposerStacked(editor: RefObject<HTMLTextAreaElement | null>, text: string) {
  const [stacked, setStacked] = useState(false)
  const pillWidth = useRef(0)
  const stackedAt = useRef(0)
  // A window that is resized or a phone that is turned wraps the words anew.
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    const words = editor.current
    if (!words) return
    const observer = new ResizeObserver(() => setWidth(words.clientWidth))
    observer.observe(words)
    return () => observer.disconnect()
  }, [editor])

  useLayoutEffect(() => (stacked || !editor.current ? undefined : keepRoomForALine(editor.current)), [editor, stacked])

  useLayoutEffect(() => {
    const words = editor.current
    if (!words) return
    const { height } = words.style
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
      setStacked(next)
      return
    }
    const { paddingTop, paddingBottom } = getComputedStyle(words)
    const most = MOST + parseFloat(paddingTop) + parseFloat(paddingBottom)
    const now = Math.min(words.scrollHeight, most)
    words.style.height = `${now}px`
    // With a line gone, a caret that comes to stand after a character gets there a picture or more late.
    if (now < parseFloat(height) && written[words.selectionStart - 1] !== "\n") hideCaret(words, CARET_LATE)
  }, [editor, text, stacked, width])

  return stacked
}
