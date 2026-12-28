/** `--dur-travel` and `--ease-out`. By the `id`, who turns the pages of a dialog ends it: see `SettingSheet`. */
const TRAVEL = { id: "grows", duration: 380, easing: "cubic-bezier(0.22, 1, 0.36, 1)" }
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
 * It does not where something else has changed it: the keyboard, by the greatest height there is, the window, or a drawer
 * over it. Nor on a phone with a field over a list (`data-tall`), which is as high as it can be from the start: iOS
 * would bring the keyboard up for a field that is still on its way.
 *
 * Called with the dialog in the page, answers with what ends it.
 */
export function growSmoothly(dialog: HTMLElement): () => void {
  let last: { height: number; width: number; most: string; window: number } | undefined
  let growing: Animation | undefined
  let holding: Animation | undefined
  const stop = () => {
    growing?.cancel()
    holding?.cancel()
    growing = holding = undefined
  }

  const observer = new ResizeObserver(() => {
    // What becomes of it meanwhile is seen at the end, and it goes on from there.
    if (growing) return
    const now = {
      height: dialog.offsetHeight,
      width: dialog.offsetWidth,
      most: getComputedStyle(dialog).maxHeight,
      window: innerHeight,
    }
    const from = last
    last = now
    if (!from?.height || !now.height || Math.abs(from.height - now.height) < 2) return
    if (from.width !== now.width || from.most !== now.most || from.window !== now.window) return
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return
    if (dialog.matches("[data-ending-style], [data-nested-drawer-open]") || isMoving(dialog)) return

    const body = dialog.querySelector<HTMLElement>('[data-slot="dialog-body"]')
    if (body && (dialog.matches("[data-tall]") || body.querySelector("[data-tall]"))) return

    // What is in it is laid out once, for the height at the end, and not for each on the way. Not by its `style`, which
    // is for who turns its pages. The greatest height is only for one that scrolls, or a page turned to would be cut off.
    const most = `${body?.offsetHeight}px`
    holding = body?.animate(
      { flexShrink: [0, 0], ...(body.scrollHeight > body.clientHeight && { maxHeight: [most, most] }) },
      TRAVEL,
    )
    const way = dialog.animate(
      // Its rows keep their height, and no scrollbar shows.
      {
        height: [`${from.height}px`, `${now.height}px`],
        alignContent: ["start", "start"],
        overflowY: ["hidden", "hidden"],
      },
      TRAVEL,
    )
    growing = way
    way.onfinish = stop
    // By who turns the pages. It is told a moment later, and also of one that `stop` has ended, when the next may be under way.
    way.oncancel = () => growing === way && stop()
  })
  observer.observe(dialog)
  return () => {
    observer.disconnect()
    stop()
  }
}
