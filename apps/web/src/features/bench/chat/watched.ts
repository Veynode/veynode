import { type BenchTab, WATCHES_SINCE } from "@veynode/protocol"

import { canDecode } from "../../../shell/frames"

/** A tab whose picture can be looked at elsewhere, as in the window over the talk. */
export type WatchedTab = Extract<BenchTab, { kind: "web" | "desktop" | "screen" }>

export const canWatch = (tab: BenchTab, protocol: number): tab is WatchedTab =>
  tab.kind === "web" ? protocol >= WATCHES_SINCE : (tab.kind === "desktop" || tab.kind === "screen") && canDecode()
