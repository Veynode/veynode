import type { BenchTab, Session } from "@veynode/protocol"
import { Sticker, type StickerKind } from "@veynode/ui"

import { AgentIcon } from "../../shell/AgentIcon"
import { lookOf } from "../../shell/look"

/** What came first into a session of tabs says what that looks like. */
const FIRST: Partial<Record<BenchTab["kind"], StickerKind>> = {
  terminal: "terminal",
  web: "globe",
  disk: "folder",
  files: "folder",
  file: "doc",
  desktop: "monitor",
  screen: "monitor",
  own: "git",
}
/** What it has until the person gives it another. A chat has its agent's mark, for which this is undefined. */
export const usualSticker = ({ agent, onlyTabs }: Session): StickerKind | undefined =>
  agent !== undefined ? undefined : onlyTabs ? ((onlyTabs.first && FIRST[onlyTabs.first]) ?? "tabs") : "terminal"

/** What the person gave it. Without that a chat has its agent's mark, for which this is undefined. */
const stickerOf = (session: Session) => {
  const { kind, color } = lookOf(session.icon, usualSticker(session))
  return kind && { kind, color }
}
export const hasSticker = (session: Session): boolean => stickerOf(session) !== undefined

/** The icon the person gave it, or else its agent's mark, or that of what is in it. `flat` is as a `Sticker` has it. */
export function SessionIcon({ session, size, flat }: { session: Session; size: number; flat?: boolean }) {
  const sticker = stickerOf(session)
  if (!sticker) return <AgentIcon agent={session.agent} size={size} />
  return <Sticker {...sticker} size={size} flat={flat} />
}
