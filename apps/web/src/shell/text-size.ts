import { textChanged } from "@veynode/virtual-list/fonts"

import { isIos } from "./install"

/** What `-apple-system-body` has on an iPhone where nobody has changed the size of text. */
const IOS_USUAL = 17
/** Larger, and few words are left on a line of a phone. iOS goes on to more than three times the usual size. */
const LEAST = 0.875
const MOST = 1.5

/** `size`: that of the probe. */
const scaleOf = (size: number, usual: number): number => (size > 0 ? Math.min(MOST, Math.max(LEAST, size / usual)) : 1)

/**
 * Has the words of the chats as large as the person has text on their phone: `--text-scale`, which ai.css and
 * composer.css of @veynode/ui take. iOS says it by its font for text and changes it at once, Android by a variable:
 * Chrome loads the page anew when it changes.
 * To be called before a chat is drawn.
 */
export function followTextSize(): void {
  const onIos = isIos(navigator)
  const probe = document.createElement("div")
  probe.ariaHidden = "true"
  const font = onIos ? "font:-apple-system-body" : "font-size:calc(16px*env(preferred-text-scale,1))"
  // At once: read back, that font is gone.
  probe.style.cssText = `${font};position:fixed;top:0;left:0;width:1em;height:0;visibility:hidden;pointer-events:none`
  // Not in the body, which React takes as its own.
  const root = document.documentElement
  root.append(probe)
  let last = 1
  const read = () => {
    const scale = scaleOf(parseFloat(getComputedStyle(probe).fontSize), onIos ? IOS_USUAL : 16)
    if (scale === last) return
    last = scale
    root.style.setProperty("--text-scale", String(scale))
    textChanged()
  }
  read()
  new ResizeObserver(read).observe(probe)
}
