import { cancelFrame, frame } from "@veynode/ui"
import type { RefObject } from "react"

/**
 * Tells the transcript, as --composer-inset on the `room`, how high what is over it (`compose`) stands: `fit` how high it
 * is laid out, `follow` how high it is drawn. They differ while the composer takes its other shape, for which it is laid
 * out at once (Motion). The talk goes with it in each picture, and by no clock of its own, or they would come apart.
 */
export function followComposer(room: RefObject<HTMLElement | null>, compose: RefObject<HTMLElement | null>) {
  let told: number | undefined

  /** Returns whether it is still on its way. */
  const tell = (asDrawn: boolean): boolean => {
    const box = compose.current
    if (!box) return false
    const laidOut = box.offsetHeight - (Number.parseFloat(getComputedStyle(box).paddingBottom) || 0)
    const left = asDrawn ? leftToGrow(box) : 0
    const height = Math.round(laidOut - left)
    if (height !== told) {
      const inset = `calc(${height}px + var(--composer-foot, 0px) - var(--composer-lowered, 0px))`
      room.current?.style.setProperty("--composer-inset", inset)
      told = height
    }
    return Math.abs(left) >= 0.5
  }
  const fit = () => {
    cancelFrame(follow)
    tell(false)
  }
  const follow = () => {
    // Once Motion has drawn the next one.
    if (tell(true)) frame.postRender(follow)
  }
  return { fit, follow, stop: () => cancelFrame(follow) }
}

/** How much lower the composer is drawn than it is laid out, in px. */
function leftToGrow(box: HTMLElement): number {
  const form = box.querySelector<HTMLElement>('[data-slot="composer"]')
  const around = form?.closest<HTMLElement>('[data-slot="composer-frame"]')
  if (!form || !around) return 0
  // The page itself may be drawn smaller, on its way in.
  const scale = around.getBoundingClientRect().height / around.offsetHeight || 1
  return form.offsetHeight - form.getBoundingClientRect().height / scale
}
