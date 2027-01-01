import { Sticker, type StickerColor, type StickerKind } from "@veynode/ui"
import type { ComponentType } from "react"

import { useNode, usePlaces } from "../../data/node"
import { isHeld } from "../../data/nodes"
import type { SettingsPart } from "../../navigation"
import { NotConnected } from "../../shell/NotConnected"
import { AccountView } from "./AccountView"
import { AgentList, OpenStore } from "./AgentList"
import { Appearance } from "./Appearance"
import { ComputerList, OpenAddComputer } from "./ComputerList"
import { Notifications } from "./Notifications"
import { OpenApps, ServerList } from "./ServerList"
import { WebBrowser } from "./WebBrowser"

type Part = {
  title: string
  sticker: [StickerKind, StickerColor?]
  View: ComponentType
  /** One button beside the title. */
  Action?: ComponentType
  /**
   * It is this browser's, or lists what is on the computers. Without a word it is the computer's the page comes from, and
   * without its node there is nothing to show.
   */
  of?: "browser" | "computers"
}

/** What Settings has, in this order. */
export const parts: Record<SettingsPart, Part> = {
  appearance: { title: "Appearance", sticker: ["daylight"], View: Appearance, of: "browser" },
  notifications: { title: "Notifications", sticker: ["bell"], View: Notifications, of: "browser" },
  account: { title: "Account", sticker: ["person"], View: AccountView },
  computers: { title: "Computers", sticker: ["laptop", "steel"], View: ComputerList, Action: OpenAddComputer },
  agents: { title: "Agents", sticker: ["robot"], View: AgentList, Action: OpenStore, of: "computers" },
  web: { title: "Browser", sticker: ["globe", "lagoon"], View: WebBrowser, of: "computers" },
  servers: {
    title: "MCP servers",
    sticker: ["plug", "sand"],
    View: ServerList,
    Action: OpenApps,
    of: "computers",
  },
}
export const partNames = Object.keys(parts) as SettingsPart[]

export function PartIcon({ part, size }: { part: SettingsPart; size: number | "row" }) {
  const [kind, color] = parts[part].sticker
  return <Sticker kind={kind} color={color} size={size} />
}

function useThere({ of }: Part): boolean {
  const own = useNode()
  const hasNone = usePlaces().length === 0
  return of === "browser" || (isHeld(own) && !(hasNone && of === "computers"))
}

export function PartView({ part }: { part: SettingsPart }) {
  const { View } = parts[part]
  return useThere(parts[part]) ? <View /> : <NotConnected />
}

export function PartAction({ part }: { part: SettingsPart }) {
  const { Action } = parts[part]
  return useThere(parts[part]) && Action ? <Action /> : null
}
