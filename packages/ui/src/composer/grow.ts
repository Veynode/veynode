import { type RefObject, useLayoutEffect, useRef } from "react"

import { cancelFrame, duration, ease, frame, transitions } from "../motion"
import { still } from "../lib/still"

const WAY_MS = transitions.morph.duration * 1000
const WAY = { duration: WAY_MS, easing: `cubic-bezier(${ease.morph.join()})` }
/** As what was sent sets off, which comes out from behind the edge. */
const LOWER = { duration: duration.glide * 1000, easing: `cubic-bezier(${ease.out.join()})` }

/** iOS draws the caret itself, and not always where the words are: it is gone for so many milliseconds. */
export const hideCaret = (words: HTMLTextAreaElement, duration: number) =>
  words.animate({ caretColor: ["transparent", "transparent"] }, duration)

const running = new WeakMap<HTMLElement, Animation>()

/**
 * Ends the glide that runs. Returns how much higher the field was drawn than it is laid out, in px: less than 0 as it grew;
 * and how much lower its words were.
 */
export function stopGrowing(words: HTMLTextAreaElement) {
  const place = words.parentElement
  const animation = place && running.get(place)
  if (!animation) return
  running.delete(place)
  if (animation.playState === "finished" || animation.playState === "idle") return
  // The field has equal block margins (-m-(--composer-edge) when stacked). Only the top
  // animates, so the bottom gives its resting position without a style flush after cancel().
  const { marginTop, marginBottom, top } = getComputedStyle(place)
  const rest = parseFloat(marginBottom)
  const lower = parseFloat(top) || 0
  animation.cancel()
  return { offset: parseFloat(marginTop) - rest, rest, lower }
}

/**
 * The field is `by` px higher than it was drawn: the composer's upper edge glides there, and the words go with it from
 * where they were, `lower` px under their place. A new line comes up from the lower edge, which cuts it off until then.
 * The composer is as high as it looks in each picture, so that what stands on it and the talk go with it.
 *
 * The words go by `top` and not by `translate`: the margin lays the field out in each picture anyway, and a browser may
 * draw a `translate` by another clock than that, so that the words would tremble against the edge.
 *
 * iOS draws the caret itself, from the upper edge of what it is in, and does not hear that this moves: it would stay some
 * px off. It is gone on the way, and once it is back iOS has its place anew.
 */
export function grow(words: HTMLTextAreaElement, by: number, lower: number, resting?: number, way = WAY): void {
  const place = words.parentElement
  if (!place || Math.abs(by) < 1 || still()) return
  const rest = resting ?? parseFloat(getComputedStyle(place).marginTop)
  const animation = place.animate(
    {
      marginTop: [`${rest - by}px`, `${rest}px`],
      top: [`${lower}px`, "0px"],
      // At the composer's edges, above and below.
      clipPath: [`inset(${Math.max(0, by - lower)}px -99px ${Math.max(0, lower)}px)`, "inset(0px -99px 0px)"],
    },
    way,
  )
  running.set(place, animation)
  if (CSS.supports("-webkit-touch-callout", "none")) hideCaret(words, way.duration + 20)
}

/**
 * With less in the `top` box the composer's upper edge glides down to what is left. Once nothing is, as when its files are
 * sent, that is another shape, and Motion's: it is laid out once, and only drawn on its way, as the talk goes up then.
 */
export function useLowering(
  editor: RefObject<HTMLTextAreaElement | null>,
  box: RefObject<HTMLElement | null>,
  top: unknown,
) {
  const was = useRef(0)
  useLayoutEffect(() => {
    const words = editor.current
    // An empty attachment row takes no space. Reading its height would lay out the new glide.
    const height = box.current?.hasChildNodes() ? box.current.offsetHeight : 0
    const less = was.current - height
    was.current = height
    if (words && less > 0) {
      const glide = stopGrowing(words)
      if (!top) {
        if (CSS.supports("-webkit-touch-callout", "none")) hideCaret(words, LOWER.duration + 20)
        return
      }
      // The words stay where they are: it is above them that there is less.
      grow(words, -less - Math.max(0, glide?.offset ?? 0), glide?.lower ?? 0, glide?.rest, LOWER)
    }
  }, [editor, box, top])
}

/**
 * The composer takes the shape for several lines (Motion): they set off from where the one line was, and the lower ones
 * would hang out of it until it is high enough. They are cut off at its lower edge meanwhile. Returns how to end it.
 */
export function keepInside(words: HTMLTextAreaElement): () => void {
  const place = words.parentElement
  const form = words.form
  if (!place || !form) return () => {}
  const cut = () => {
    const out = place.getBoundingClientRect().bottom - form.getBoundingClientRect().bottom
    place.style.clipPath = out > 0.5 ? `inset(-99px -99px ${out}px)` : ""
  }
  const stop = () => {
    clearTimeout(late)
    cancelFrame(cut)
    place.style.clipPath = ""
  }
  queueMicrotask(cut) // Motion has put everything where it was by then
  frame.postRender(cut, true)
  const late = setTimeout(stop, WAY_MS + 100) // also when it was held up on its way
  return stop
}

/** Where the first line begins in the field. */
export function startOf(words: HTMLTextAreaElement): { left: number; top: number } {
  const { paddingLeft, paddingTop } = getComputedStyle(words)
  return { left: parseFloat(paddingLeft), top: parseFloat(paddingTop) }
}

/** In its other shape the field has other room around the words. Motion moves the field: they set off from where they were. */
export function moveStart(words: HTMLTextAreaElement, was: { left: number; top: number }): void {
  if (still()) return
  const { left, top } = startOf(words)
  const way = words.animate({ translate: [`${was.left - left}px ${was.top - top}px`, "0px 0px"] }, WAY)
  // Left to itself Safari begins it when it likes, and draws it at its end until then. Motion begins with the next frame.
  way.pause()
  requestAnimationFrame(() => {
    if (way.playState === "paused") way.startTime = document.timeline.currentTime
  })
}
