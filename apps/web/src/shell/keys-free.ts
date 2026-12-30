import { useMode } from "@veynode/navigation/react"
import { useMediaQuery } from "@veynode/ui"

/**
 * A mouse or a trackpad is there, and a keyboard with it as a rule: keys may go to what takes them, without a tap. Not
 * `any-pointer: fine`, which a pen is too: Android says that of each tablet that could have one.
 */
export const hasMouse = (): boolean => matchMedia("(pointer: fine), (any-hover: hover)").matches

/**
 * Whether a field may have the focus before anybody asked for it, on what is there to be looked through as well. With
 * nothing but a finger, also on an iPad, that brings up the keyboard, which covers what the person came to see.
 */
export function useFocusesUnasked(): boolean {
  const canPoint = useMediaQuery("(any-hover: hover)")
  return useMode() !== "stack" && canPoint
}

/** What the person wrote in is there anew in another layout, and is about to have the focus again (use-fit.ts). */
let areComing = false
export const areKeysComing = () => areComing
export const keysCome = (to: boolean) => void (areComing = to)

/** Where the focus was after the last step through the tabs with a shortcut. */
let stayed: Element | null = null

/** The keys stay where they are, whatever comes up now, until the focus moves. */
export const stayThere = () => {
  stayed = document.activeElement === document.body ? null : document.activeElement
  stayed?.addEventListener("blur", () => (stayed = null), { once: true })
}

/** The person goes through the tabs, with a shortcut or the arrow keys, and wants to go on. */
export function isSteppingTabs(): boolean {
  const at = document.activeElement
  return at !== null && (at === stayed || at.matches('[role="tab"]:focus-visible'))
}

/**
 * Whether the keys may go to what came up beside a chat: not while the person writes there, went to another chat or goes
 * through the tabs.
 */
export function areKeysFree(): boolean {
  const at = document.activeElement
  if (areComing) return false
  if (!at || at === document.body) return true
  return at.closest("[data-pane]") !== null && !isSteppingTabs()
}
