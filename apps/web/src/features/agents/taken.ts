import { settle } from "@veynode/ui"

/**
 * What has taken a chat gives way a little, once: the icon of the pinned ones, or of the archived ones. It is called when
 * the computer has done it, and the frame after that has the icon where this is the first chat there.
 */
export const taken = (by: "pinned" | "archived"): void =>
  void requestAnimationFrame(() => document.querySelectorAll(`[data-takes="${by}"]`).forEach(settle))
