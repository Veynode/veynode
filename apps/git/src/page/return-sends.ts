import { enterSends } from "@veynode/ui"

/** Whether this key press sends what is written. On a screen that is touched Return is a new line, but not with ⌘ or Ctrl. */
export const returnSends = (press: KeyboardEvent): boolean =>
  enterSends(press, matchMedia("(pointer: coarse)").matches && !press.metaKey && !press.ctrlKey)
