import { duration, ease } from "@veynode/ui"
import { type RefObject, useLayoutEffect, useMemo, useRef } from "react"

import { type Curve, goingOn, pace, speedAt } from "./pace"

const GLIDE_MS = duration.glide * 1000

const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches

/**
 * It begins with the next frame, or with the one that is being made (`inFrame`). Left to itself, Safari begins each
 * animation when it likes, and two that are made for the same thing come apart.
 */
function animate(el: Element, frames: Keyframe[], { ms, inFrame = false }: { ms: number; inFrame?: boolean }) {
  const animation = el.animate(frames, ms)
  animation.pause()
  const begin = () => {
    if (animation.playState === "paused") animation.startTime = document.timeline.currentTime
  }
  if (inFrame) begin()
  else requestAnimationFrame(begin)
  return animation
}

/**
 * The list goes to its end at once, and what is in it is drawn as if it glided there: `by` px from where it
 * was to where it is. More that comes on the way is added to what is left. `content` needs a parent that
 * clips it, as it hangs out below on its way. `low` is the last thing in it.
 */
export function useGlide(content: RefObject<HTMLElement | null>, low: RefObject<HTMLElement | null>) {
  const running = useRef<Animation[]>([])
  return useMemo(() => {
    const lines = pace(GLIDE_MS)
    /** The last glide of the content. */
    let glide: { animation: Animation; from: number; ms: number; curve: Curve; was: number } | undefined
    // "none" when it is there.
    const leftOf = (el: Element | null) =>
      (el && Number.parseFloat(getComputedStyle(el).translate.split(" ")[1] ?? "")) || 0
    /** In px a ms, up. */
    const speed = () => {
      if (!glide) return 0
      const { animation, from, ms, curve, was } = glide
      const time = Number(animation.currentTime ?? 0)
      // Nobody has seen it move yet. When a turn ends the talk gets lower and as high again before that is painted.
      if (time < 1) return was
      return (speedAt(curve, time / ms) * from) / ms
    }
    /** Returns how much lower it was drawn than it is now. */
    const stop = () => {
      const left = leftOf(content.current)
      for (const animation of running.current) animation.cancel()
      running.current = []
      glide = undefined
      return left
    }
    return {
      stop,
      isOn: () => leftOf(content.current) !== 0,
      /**
       * `rests`: what grew is above `low`, which stays where it is on the screen. `grows`: it is an answer that is being
       * written, line after line.
       */
      by(px: number, most: number, { rests = false, inFrame = false, grows = false } = {}) {
        const el = content.current
        if (!el || still()) return
        const lowLeft = leftOf(low.current)
        const was = speed()
        const left = stop()
        if (!grows) lines.rest()
        if (Math.abs(px) > most) return
        // Further than that no rows are drawn.
        const from = Math.max(-most, Math.min(most, left + px))
        const lowFrom = lowLeft + (rests ? left - from : 0)
        const steady = grows && px > 0 ? lines.next(performance.now()) : undefined
        const ms = steady ?? GLIDE_MS
        const easing = steady === undefined || from <= 0 ? ease.out : goingOn((was * ms) / from)
        for (const [what, by] of [[el, from] as const, [low.current, lowFrom] as const])
          if (what && Math.abs(by) >= 1) {
            const animation = animate(what, slide(`0 ${by}px`, curve(easing)), {
              ms,
              // One that goes on does so from where it is in this frame, or it would stop for one.
              inFrame: inFrame || steady !== undefined,
            })
            running.current.push(animation)
            if (what === el) glide = { animation, from, ms, curve: easing, was }
          }
      },
    }
  }, [content, low])
}

/** A box that is as wide as its words glides to its new width when they change, also from the middle of a glide. */
export function useWidthGlide(box: RefObject<HTMLElement | null>, words: string | undefined) {
  const width = useRef<number>(undefined)
  const running = useRef<Animation>(undefined)
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const isGliding = running.current?.playState === "running" || running.current?.playState === "paused"
    const from = isGliding ? el.offsetWidth : width.current
    running.current?.cancel()
    const to = el.offsetWidth
    width.current = to
    if (from === undefined || from === to || still()) return
    const easing = curve(ease.morph)
    running.current = animate(el, [{ width: `${from}px`, easing }, { width: `${to}px` }], { ms: duration.glide * 1000 })
  }, [box, words])
}

const curve = (points: readonly number[]) => `cubic-bezier(${points.join(",")})`
const slide = (from: string, easing: string): Keyframe[] => [{ translate: from, easing }, { translate: "0 0" }]

/** A sent message rises to its place from where its words stood in the composer, with the pictures it has. */
export function lift(row: Element, words: Element, inFrame: boolean) {
  const content = row.querySelector('[data-slot="message-content"]')
  // Without words the last picture is what rises from there.
  const last = content?.lastElementChild
  const picture = last?.matches('[data-slot="sent-pictures"]') ? last.lastElementChild : last
  const said = content?.querySelector('[data-slot="bubble"]') ?? picture
  if (!content || !said || still()) return
  const b = said.getBoundingClientRect()
  const w = words.getBoundingClientRect()
  const from = `${w.left + 4 - b.left}px ${w.top + w.height / 2 - (b.top + b.height / 2)}px`
  animate(content, slide(from, curve(ease.out)), { ms: duration.pop * 1000, inFrame })
}

const POP = curve(ease.spring)

/** A reply grows out of its speaker's lower corner, and is opaque before it has its size. */
export function grow(row: Element, inFrame: boolean) {
  const message = row.querySelector<HTMLElement>('[data-slot="message"]')
  if (!message || still()) return
  message.style.transformOrigin = "0 100%"
  const small = { opacity: 0, translate: "0 8px", scale: "0.94", easing: POP }
  animate(message, [small, { opacity: 1, offset: 0.6, easing: POP }, { opacity: 1, translate: "0 0", scale: "1" }], {
    ms: duration.pop * 1000,
    inFrame,
  })
}
