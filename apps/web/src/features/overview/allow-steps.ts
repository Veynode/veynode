import type { ComputerUseStatus } from "@veynode/protocol"

/**
 * How far the card is that asks for what macOS wants. `ask`: nothing was pressed yet. `settings`: the person is in System
 * Settings. `look`: all is given, and a picture of the screen shows whether it works.
 */
export type AllowStep = "ask" | "settings" | "look"

/**
 * Undefined: there is nothing to ask for, or nobody to ask. `isAllowing`: the person has pressed Allow, and the card has
 * not told them yet that it worked. `isClosed`: they do not want to be asked here.
 */
export function allowStep(
  status: ComputerUseStatus | undefined,
  isAllowing: boolean,
  isClosed: boolean,
): AllowStep | undefined {
  // Without a program it is no Mac, or nobody knows what the person would have to allow.
  if (!status?.available || status.program === undefined) return undefined
  if (status.missing.length === 0) return isAllowing ? "look" : undefined
  if (isClosed) return undefined
  return isAllowing ? "settings" : "ask"
}
