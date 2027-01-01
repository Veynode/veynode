import type { BenchTab, Params, Session } from "@veynode/protocol"
import { createContext, useContext } from "react"

import { nodes } from "../../data/node"

/** A tab that is on another computer, for what is drawn in it. `tab`: the one beside the chat, which the address names. */
export type Far = { chat: Session; tab: string; of: string; name: string }
export const FarContext = createContext<Far | undefined>(undefined)

/** The conversation that a tab is beside: of one on another computer that is not the session it is in. */
export const useChatBeside = (session: Session): Session => useContext(FarContext)?.chat ?? session

type Opened<K> = Omit<Extract<Params<"bench/open">, { kind: K }>, "sessionId" | "instead">

/** What is to run on another computer, beside a chat. `of`: that one's Global. `what`: as it is opened there. */
export type FarOpened = {
  sessionId: string
  kind: "far"
  of: string
  name: string
  what: Opened<"terminal"> | Opened<"web">
  instead?: string | undefined
}

/** First there and then here, each on its own line: the two computers need not know of each other. */
export async function openFar({ what, ...far }: FarOpened): Promise<string> {
  const { of, name, sessionId } = far
  const { node } = nodes.of(of)
  if (!node.has(of)) throw new Error(`${name} is not connected`)
  const tab = await node.request("bench/open", { sessionId: of, ...what })
  try {
    return await nodes.of(sessionId).node.request("bench/open", { ...far, is: what.kind, tab })
  } catch (error) {
    // Nobody would know of it.
    node.closeTabs(of, [tab]).catch(() => {})
    throw error
  }
}

/** One that is back beside the chat is so on its computer, too. Where that did not work the tab says so. */
export async function reopenFar(tab: BenchTab | undefined): Promise<void> {
  if (tab?.kind !== "far") return
  const { node } = nodes.of(tab.of)
  if (node.has(tab.of)) await node.request("bench/reopen", { sessionId: tab.of, tabId: tab.tab }).catch(() => {})
}
