import { ease, transitions } from "@veynode/ui"

const WAY = { duration: transitions.morph.duration * 1000, easing: `cubic-bezier(${ease.morph.join()})` }

/**
 * The composer of the New page stays where it is while it gets higher or lower, and what is above goes with it. The page
 * scrolls in each picture of the glide, as the keyboard's controller only looks at a keystroke, when the composer is still
 * as high as before. Into its other shape the composer is laid out at once (Motion): there what is above glides too.
 */
export function holdFoot(foot: HTMLDivElement) {
  const scroller = foot.closest<HTMLElement>("[data-keyboard-scroll]")
  const above = foot.previousElementSibling
  if (!scroller || !(above instanceof HTMLElement)) return
  const isStacked = () => foot.querySelector('[data-slot="composer"][data-stacked]') !== null
  const top = () => (above.firstElementChild ?? above).getBoundingClientRect().top
  let stacked = isStacked()
  let was: number | undefined
  const note = () => {
    was = top()
  }
  const held = new ResizeObserver(() => {
    if (foot.contains(document.activeElement)) scroller.scrollTop = scroller.scrollHeight - scroller.clientHeight
    if (stacked === isStacked()) return
    stacked = !stacked
    const way = was === undefined ? 0 : was - top()
    if (Math.abs(way) >= 1 && !matchMedia("(prefers-reduced-motion: reduce)").matches)
      above.animate({ translate: [`0 ${way}px`, "0 0"] }, WAY)
  })
  held.observe(foot)
  foot.addEventListener("beforeinput", note)
  return () => {
    held.disconnect()
    foot.removeEventListener("beforeinput", note)
  }
}
