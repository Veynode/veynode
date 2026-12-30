import { getKeyboardState, subscribeKeyboard } from "@veynode/keyboard"
import { onIos } from "@veynode/keyboard/window"

/** What a soft keyboard types into, for another computer. Some tell nothing of a delete in an empty field. */
export function fillField(field: HTMLTextAreaElement) {
  field.value = "  "
  field.setSelectionRange(1, 1)
}

/**
 * For a field that has the focus so that the keys of a real keyboard arrive: on a touch screen outside of iOS the one on
 * the screen stays away, which comes with any focus there, and again with each tap while a field has it. Keys and their
 * input methods go on. A computer without touch has no such keyboard, and its field is left as it is.
 */
export function hideKeyboard(field: HTMLTextAreaElement) {
  if (navigator.maxTouchPoints > 0 && !onIos(navigator)) field.inputMode = "none"
}

/** The person wants the one on the screen, until they put it away. */
export function showKeyboard(field: HTMLTextAreaElement) {
  field.inputMode = ""
  field.focus({ preventScroll: true })
}

/** Holds a field to that: the keyboard on the screen comes only when it is asked for. */
export function keepsKeyboardAway(field: HTMLTextAreaElement): () => void {
  let wasUp = false
  const hide = () => hideKeyboard(field)
  const unsubscribe = subscribeKeyboard(() => {
    const { up } = getKeyboardState()
    if (wasUp && !up) hide()
    wasUp = up
  })
  hide()
  field.addEventListener("blur", hide)
  return () => {
    unsubscribe()
    field.removeEventListener("blur", hide)
  }
}

type SoftKey = "Backspace" | "Delete" | "Enter"

/** Held down, Backspace takes words and lines on some. There it is one character each time. */
const KEYS: Record<string, SoftKey> = {
  deleteContentBackward: "Backspace",
  deleteWordBackward: "Backspace",
  deleteSoftLineBackward: "Backspace",
  deleteHardLineBackward: "Backspace",
  deleteContentForward: "Delete",
  deleteWordForward: "Delete",
  insertLineBreak: "Enter",
  insertParagraph: "Enter",
}
/** The key behind what is told as `inputType`: a soft keyboard names no key, only what it does. */
export const softKeyOf = (inputType: string): SoftKey | undefined => KEYS[inputType]
