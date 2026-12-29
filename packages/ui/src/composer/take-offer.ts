import { cancelFrame, duration, ease, frame, transitions } from "../motion"

const curve = (of: readonly number[]) => `cubic-bezier(${of.join()})`
/** As long as the composer takes to its other shape, which grows around the words meanwhile. */
const WAY = { duration: transitions.morph.duration * 1000, easing: curve(ease.morph) }

/**
 * Words that are offered over the field go into it: they set off from where they are read, and the line around them
 * fades. Call it before they are written. What it returns moves them, once they are laid out in the field and before
 * that is drawn.
 */
export function takeOffer(field: HTMLTextAreaElement, line: HTMLElement): () => void {
  const words = line.querySelector("span")
  const place = field.parentElement
  const box = line.parentElement
  const form = field.form
  if (!words || !place || !box || !form || matchMedia("(prefers-reduced-motion: reduce)").matches) return () => {}
  // From the composer's lower edge, which stays when it grows: a keyboard may move all of it meanwhile.
  const inBox = (what: Element) => {
    const { left, bottom } = box.getBoundingClientRect()
    const rect = what.getBoundingClientRect()
    return { left: rect.left - left, top: rect.top - bottom, bottom: bottom - rect.bottom, height: rect.height }
  }
  const from = inBox(words)
  const { color, fontSize } = getComputedStyle(words)

  const around = line.cloneNode(true) as HTMLElement
  around.inert = true
  around.ariaHidden = "true"
  // It stays where it was, also as the composer grows, and the words are seen through it.
  Object.assign(around.style, { bottom: `${inBox(line).bottom}px`, background: "none", transition: "none" })
  around.querySelector("span")!.style.visibility = "hidden"

  return () => {
    box.append(around)
    const goes = around.animate({ opacity: [1, 0] }, { duration: duration.press * 1000, fill: "forwards" })
    goes.onfinish = goes.oncancel = () => around.remove()

    const style = getComputedStyle(field)
    const left = parseFloat(style.paddingLeft)
    const top = parseFloat(style.paddingTop)
    const lineHeight = parseFloat(style.lineHeight)
    const middle = top + lineHeight / 2
    // Where it is drawn now: mostly still where it was, as it moves by itself to where the other shape has it (Motion).
    const now = inBox(place)
    const way = field.animate(
      {
        transformOrigin: [`${left}px ${middle}px`, `${left}px ${middle}px`],
        translate: [`${from.left - now.left - left}px ${from.top + from.height / 2 - now.top - middle}px`, "0px 0px"],
        scale: [`${parseFloat(fontSize) / parseFloat(style.fontSize)}`, "1"],
        color: [color, style.color],
        // Only the first line was to be seen before.
        clipPath: [`inset(0 0 calc(100% - ${top + lineHeight}px) 0)`, "inset(0)"],
        // iOS draws the caret where it will be.
        caretColor: ["transparent", "transparent"],
      },
      WAY,
    )
    // Its place moves with the composer, so the words go as far in each picture as that has grown: by a clock of their own
    // they would sway. Where it does not grow, they go by themselves.
    const least = form.getBoundingClientRect().height
    const grows = form.offsetHeight - least
    if (grows < 1) return
    way.effect!.updateTiming({ easing: "linear" })
    way.pause()
    const follow = () => {
      const grown = (form.getBoundingClientRect().height - least) / grows
      way.currentTime = Math.min(Math.max(grown, 0), 1) * WAY.duration
    }
    frame.postRender(follow, true)
    // Also when it was held up on its way.
    setTimeout(() => {
      cancelFrame(follow)
      way.cancel()
    }, WAY.duration + 100)
  }
}
