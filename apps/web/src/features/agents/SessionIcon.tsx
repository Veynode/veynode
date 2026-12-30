import type { BenchTab, Session } from "@veynode/protocol"
import { Sticker, type StickerKind } from "@veynode/ui"

import { AgentIcon } from "../../shell/AgentIcon"
import type { Row } from "../../data/row-of"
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
export function SessionIcon({ session, size, flat }: { session: Row; size: number; flat?: boolean }) {
  const sticker = stickerOf(session)
  const [first, second] = session.agents ?? []
  if (!sticker && first !== undefined && second !== undefined)
    return (
      // Its two marks go by the size it has, which is another one in the list of a phone.
      <span className="relative block flex-none" style={{ width: size, height: size }}>
        <span className="absolute top-0 left-0 size-[64%] *:size-full!">
          <AgentIcon agent={first} />
        </span>
        <span className="absolute right-0 bottom-0 size-[64%] *:size-full!">
          <AgentIcon agent={second} />
        </span>
      </span>
    )
  if (!sticker) return <AgentIcon agent={session.agent} size={size} />
  return <Sticker {...sticker} size={size} flat={flat} />
}
