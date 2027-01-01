import { duration, ease } from "@veynode/ui"
import { type RefObject, useEffectEvent, useLayoutEffect, useMemo, useRef } from "react"

import { type Curve, goingOn, pace, speedAt } from "./pace"

const GLIDE_MS = duration.glide * 1000

export const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches

/** The frame that draws what was sent takes long, and its time would be missing from the way: it goes off in the one after. */
export const SENT_IN = 2

/**
 * It begins `inFrames` from now: with the next one, or with the one that is being made (0). Left to itself, Safari begins
 * each animation when it likes, and two that are made for the same thing come apart.
 */
export function animate(el: Element, frames: Keyframe[], { ms, inFrames = 1 }: { ms: number; inFrames?: number }) {
  const animation = el.animate(frames, ms)
  animation.pause()
  const begin = (left: number) => {
    if (animation.playState !== "paused") return
    if (left > 0) requestAnimationFrame(() => begin(left - 1))
    else animation.startTime = document.timeline.currentTime
  }
  begin(inFrames)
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
      left: () => leftOf(content.current),
      /**
       * `rests`: what grew is above `low`, which stays where it is on the screen. `grows`: it is an answer that is being
       * written, line after line. `lasts`: so many ms, as something else that goes along.
       */
      by(px: number, most: number, { rests = false, inFrames = 1, grows = false, lasts = GLIDE_MS } = {}) {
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
        const ms = steady ?? lasts
        const easing = steady === undefined || from <= 0 ? ease.out : goingOn((was * ms) / from)
        for (const [what, by] of [[el, from] as const, [low.current, lowFrom] as const])
          if (what && Math.abs(by) >= 1) {
            const animation = animate(what, slide(`0 ${by}px`, curve(easing)), {
              ms,
              // One that goes on does so from where it is in this frame, or it would stop for one.
              inFrames: steady === undefined ? inFrames : 0,
            })
            running.current.push(animation)
            if (what === el) glide = { animation, from, ms, curve: easing, was }
          }
      },
    }
  }, [content, low, running])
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

/**
 * A box in the talk opens from the size it had to the one it has when `opens` is set, and `onOpen` is called when it is
 * there. What it was lies over it (`sent-was`) and fades. The talk goes up with it frame by frame: it has `data-opens` meanwhile, by which MessageList knows.
 */
export function useOpening(box: RefObject<HTMLElement | null>, opens: boolean, onOpen: () => void) {
  const look = useRef<Keyframe>(undefined)
  const done = useEffectEvent(onOpen)
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const from = look.current
    // In parts of a px, or the last word of a card would not fit any more.
    const { width, height } = getComputedStyle(el)
    const to = { width, height, borderRadius: getComputedStyle(el.firstElementChild ?? el).borderTopLeftRadius }
    look.current = to
    if (!opens) return
    if (!from || still()) return done()
    const ms = duration.glide * 1000
    const opening = animate(el, [{ ...from, easing: curve(ease.morph) }, to], { ms })
    // Not in CSS: Safari would begin that earlier, and be done before the box is any larger.
    const was = el.querySelector('[data-slot="sent-was"]')
    if (was) animate(was, [{ opacity: 1, easing: curve(ease.morph) }, { opacity: 0 }], { ms })
    opening.onfinish = () => done()
    return () => opening.cancel()
  }, [box, opens])
}

/** Once the message that this is in has come out of the composer (`lift`). */
export async function arrived(part: Element): Promise<void> {
  const flights = part.closest('[data-slot="message-content"]')?.getAnimations({ subtree: true }) ?? []
  await Promise.allSettled(flights.map(({ finished }) => finished))
}

/** How much lower it is drawn than where it is going. "none" when it is there. */
export const leftOf = (el: Element | null) =>
  (el && Number.parseFloat(getComputedStyle(el).translate.split(" ")[1] ?? "")) || 0

export const curve = (points: readonly number[]) => `cubic-bezier(${points.join(",")})`
export const slide = (from: string, easing: string): Keyframe[] => [{ translate: from, easing }, { translate: "0 0" }]

const POP = curve(ease.spring)

/** A reply grows out of its speaker's lower corner, and is opaque before it has its size. */
export function grow(row: Element, inFrames: number) {
  const message = row.querySelector<HTMLElement>('[data-slot="message"]')
  if (!message || still()) return
  message.style.transformOrigin = "0 100%"
  const small = { opacity: 0, translate: "0 8px", scale: "0.94", easing: POP }
  animate(message, [small, { opacity: 1, offset: 0.6, easing: POP }, { opacity: 1, translate: "0 0", scale: "1" }], {
    ms: duration.pop * 1000,
    inFrames,
  })
}
