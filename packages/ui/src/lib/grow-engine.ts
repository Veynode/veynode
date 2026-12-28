/** `--dur-travel` and `--ease-out`. */
const TRAVEL = { duration: 380, easing: "cubic-bezier(0.22, 1, 0.36, 1)" }
const HEIGHTS = ["height", "maxHeight", "gridTemplateRows"]

/** Something in it, or it itself, is on its way to another height already, as a part that folds out. */
const isMoving = (dialog: HTMLElement) =>
  dialog.getAnimations({ subtree: true }).some((way) => {
    if (way.playState === "finished" || !(way.effect instanceof KeyframeEffect)) return false
    return way.effect.getKeyframes().some((frame) => HEIGHTS.some((height) => height in frame))
  })

/**
 * A dialog is as high as what is in it. When that becomes more or less, such as what was loaded in place of its
 * skeleton, the dialog goes to its new height instead of being there at once. `auto` to `auto` is no transition to CSS.
 *
 * It does not where something else has changed it: the keyboard, by the greatest height there is, the window, by the
 * width, or a drawer over it. Called with the dialog in the page, answers with what ends it.
 */
export function growSmoothly(dialog: HTMLElement): () => void {
  let last: { height: number; width: number; most: string } | undefined
  let growing: Animation | undefined
  let release: (() => void) | undefined

  const observer = new ResizeObserver(() => {
    // What becomes of it meanwhile is seen at the end, and it goes on from there.
    if (growing) return
    const now = { height: dialog.offsetHeight, width: dialog.offsetWidth, most: getComputedStyle(dialog).maxHeight }
    const from = last
    last = now
    if (!from?.height || !now.height || Math.abs(from.height - now.height) < 2) return
    if (from.width !== now.width || from.most !== now.most || matchMedia("(prefers-reduced-motion: reduce)").matches)
      return
    if (dialog.matches("[data-ending-style], [data-nested-drawer-open]") || isMoving(dialog)) return

    // What is in it is laid out once, for the height at the end, and not for each on the way.
    const body = dialog.querySelector<HTMLElement>('[data-slot="dialog-body"]')
    if (body) Object.assign(body.style, { flex: "none", maxHeight: `${body.offsetHeight}px` })
    growing = dialog.animate(
      // Its rows keep their height, and no scrollbar shows.
      {
        height: [`${from.height}px`, `${now.height}px`],
        alignContent: ["start", "start"],
        overflowY: ["hidden", "hidden"],
      },
      TRAVEL,
    )
    release = () => {
      growing = undefined
      if (body) Object.assign(body.style, { flex: "", maxHeight: "" })
    }
    growing.onfinish = release
  })
  observer.observe(dialog)
  return () => {
    observer.disconnect()
    growing?.cancel()
    release?.()
  }
}
