import { useEffect } from "react"

import { unsent } from "../data/unsent"
import { theRest } from "./later"

/** Not in the first script: nothing flies before the first page is there. */
const load = () => import("./fly-in")

/**
 * Whatever a part of the app adds to a composer flies there: from where it says, or from where the person pressed.
 * On a phone, `wide` false, only what says that the composer is in sight (`phone`): often it is on another page.
 */
export function useFlyIn(wide: boolean) {
  useEffect(() => void theRest.then(load).catch(() => {}), [])
  useEffect(() => {
    let pressed: PointerEvent | undefined
    const press = (event: PointerEvent) => void (pressed = event)
    window.addEventListener("pointerdown", press, true)
    const unlisten = unsent.onAdded((chat, one, from) => {
      const phone = from && "phone" in from ? from.phone : undefined
      if (!wide && !phone) return false
      if (document.hidden || matchMedia("(prefers-reduced-motion: reduce)").matches) return false
      const isLed = !wide && phone === "leads"
      // What is in front now: the code may still be on its way.
      const { activeElement } = document
      load()
        .then(({ flyIn, startOf }) => flyIn(chat, one, from ?? startOf(activeElement, pressed), isLed))
        .catch(() => {})
      return true
    })
    return () => {
      window.removeEventListener("pointerdown", press, true)
      unlisten()
    }
  }, [wide])
}
