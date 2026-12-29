const LIFT = "--stack-keyboard"
const TYPED_IN = "textarea, [contenteditable], input:not([type=checkbox], [type=radio], [type=range], [type=button])"

/**
 * A dialog that opens over the keyboard of a field behind it. That keyboard goes as the dialog takes the focus, and
 * `--stack-keyboard` says so only once it is gone: the dialog would come in above it, and then drop to its place.
 * So it takes no notice of a keyboard until a field of its own has the focus, or that one is gone.
 */
export function awaitOwnKeyboard(dialog: HTMLElement): () => void {
  const root = document.documentElement
  if (!parseFloat(root.style.getPropertyValue(LIFT)) || dialog.contains(document.activeElement)) return () => {}
  const stop = () => {
    gone.disconnect()
    dialog.removeEventListener("focusin", onFocus)
    dialog.style.removeProperty(LIFT)
  }
  const onFocus = ({ target }: FocusEvent) => {
    if (target instanceof Element && target.matches(TYPED_IN)) stop()
  }
  const gone = new MutationObserver(() => {
    if (!root.style.getPropertyValue(LIFT)) stop()
  })
  dialog.style.setProperty(LIFT, "0px")
  dialog.addEventListener("focusin", onFocus)
  gone.observe(root, { attributeFilter: ["style"] })
  return stop
}
