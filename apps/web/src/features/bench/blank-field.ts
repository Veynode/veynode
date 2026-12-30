import { hasMouse } from "../../shell/keys-free"

/** The blank tab in front: the person goes on writing in it. Not where that brings up a keyboard on the screen. */
export function writeInBlank(): void {
  if (!hasMouse()) return
  // Of two panes with one, that where the focus is.
  const pane = document.activeElement?.closest("[data-pane]") ?? document
  pane.querySelector<HTMLElement>('[data-slot="blank-page"] input')?.focus({ preventScroll: true })
}
