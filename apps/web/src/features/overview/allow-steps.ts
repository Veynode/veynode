import type { ComputerPermission, ComputerUseStatus, DiskAccess } from "@veynode/protocol"

/** What the person has pressed: to be asked for the screen, or only for what is optional. */
export type Acting = "screen" | "more"

export type AllowState = {
  /** Undefined until the computer has said it, as below. */
  status: ComputerUseStatus | undefined
  /** Null: that computer does not have it to give. */
  files: DiskAccess["state"] | null | undefined
  /** `blocked`: the person has said no before. Null: this browser can have none. */
  notices: "on" | "off" | "blocked" | null | undefined
  /** A picture of the screen has come since all for it was given. */
  isSeen: boolean
  acting: Acting | undefined
  /** They have put the card away while the screen was missing, and while only the rest was. */
  isClosed: boolean
  isMoreClosed: boolean
}

/**
 * What the card asks for. `all`: the screen, and below it what is optional. `more`: only that, on a Mac whose screen can be
 * seen already. `ready`: nothing any more, and it goes. Undefined: there is no card.
 */
export type AllowCard = "all" | "more" | "ready"

export function allowCard(state: AllowState): AllowCard | undefined {
  const { status, files, notices, isSeen, acting, isClosed, isMoreClosed } = state
  // Without a program it is no Mac, or nobody knows what the person would have to allow. The card comes with all its rows.
  if (!status?.available || status.program === undefined || files === undefined || notices === undefined)
    return undefined
  if (status.missing.length > 0) return isClosed ? undefined : "all"
  // Who has said no to notifications is not asked about them again.
  const hasMore = files === "missing" || files === "restart" || notices === "off"
  if (acting === "screen") return isSeen && !hasMore ? "ready" : "all"
  if (!hasMore) return acting && "ready"
  return isMoreClosed ? undefined : "more"
}

/** How it stands with the screen. `settings`: the person is in System Settings. `look`: a picture shows whether it works. */
export type ScreenStep = "ask" | "settings" | "look"

export function screenStep(missing: ComputerPermission[], acting: Acting | undefined): ScreenStep {
  if (missing.length === 0) return "look"
  return acting === "screen" ? "settings" : "ask"
}
