import { Sticker } from "@veynode/ui"

import { AppIcon } from "../../../shell/AppIcon"
import type { App, Tool } from "./pinned"

export const CardIcon = ({ card, size }: { card: Tool | App; size: number }) =>
  card.kind === "tool" ? (
    <Sticker kind={card.sticker} size={size} />
  ) : (
    <AppIcon place={card.place} server={card.server} size={size} />
  )
