import { computerMentionOf, type Mention, serverKey } from "@veynode/protocol"
import { Sticker } from "@veynode/ui"
import { useCallback, useSyncExternalStore } from "react"

import { nodes, useNodes, usePlaceAt } from "../../../data/node"
import { useOfSession } from "../../../data/use-session"
import type { Place } from "../../../data/nodes"
import { AgentIcon } from "../../../shell/AgentIcon"
import { SessionAppIcon } from "../../../shell/AppIcon"
import { ComputerIcon, computerPaint } from "../../../shell/ComputerIcon"
import { TabIcon } from "../look"
import { DesktopAppIcon } from "./DesktopAppIcon"

/** `beside`: the chat that has the tabs. */
type Props = { mention: Mention; beside: string; size: number }

/** Resolves a `@computer` mention to its current `Place`, by device id when recorded or else by mention name. */
function mentionedComputerOf(places: Place[], { name, on }: Pick<Mention, "name" | "on">): Place | undefined {
  return on !== undefined
    ? places.find((one) => one.device === on)
    : places.find((one) => computerMentionOf(one.name)?.toLowerCase() === name)
}

/** The computers as a mention finds them, each with its color: another string only when one of these changes. */
const tintsNow = () =>
  JSON.stringify(
    nodes.view().places.map((one) => [one.device, computerMentionOf(one.name)?.toLowerCase(), computerPaint(one)]),
  )

/** Subtle tint color for `@computer` mentions only; other mention kinds stay neutral. */
export function useMentionTint(): (mention: Pick<Mention, "kind" | "name" | "on">) => string | undefined {
  const tints = useSyncExternalStore(nodes.subscribe, tintsNow, tintsNow)
  return useCallback(
    ({ kind, name, on }) => {
      if (kind !== "computer") return undefined
      const all = JSON.parse(tints) as [string | null, string | null, string][]
      return all.find(([device, called]) => (on === undefined ? called === name : device === on))?.[2]
    },
    [tints],
  )
}

/** The icon of what was named after an @ when it was sent. What is gone since then has that of its kind. */
export function MentionIcon({ mention, beside, size }: Props) {
  const { kind, name, of, on } = mention
  if (kind === "server") return <SessionAppIcon sessionId={beside} server={serverKey(of ?? name, on)} size={size} />
  if (kind === "chat" || kind === "agent") return <AgentIcon agent={of} size={size} />
  if (kind === "computer") return <NamedComputer name={name} on={on} size={size} />
  if (kind === "app" && on !== undefined) return <NamedElsewhere id={of} on={on} size={size} />
  if (kind === "app") return <DesktopAppIcon place={nodes.of(beside)} id={of ?? ""} size={size} />
  if (kind === "web") return <NamedPage tabId={of} beside={beside} size={size} />
  return <Sticker kind={kind === "desktop" ? "monitor" : "terminal"} size={size} flat={false} />
}

function NamedComputer({ name, on, size }: { name: string; on: string | undefined; size: number }) {
  const { places } = useNodes()
  const place = mentionedComputerOf(places, { name, on })
  return place ? <ComputerIcon place={place} size={size} /> : <Sticker kind="desktop-any" size={size} flat={false} />
}

function NamedElsewhere({ id, on, size }: { id: string | undefined; on: string; size: number }) {
  const place = usePlaceAt(on)
  if (!place || id === undefined) return <Sticker kind="monitor" size={size} flat={false} />
  return <DesktopAppIcon place={place} id={id} size={size} />
}

function NamedPage({ tabId, beside, size }: { tabId: string | undefined; beside: string; size: number }) {
  const tab = useOfSession(beside, (view) => view.state.bench.tabs).find(({ id }) => id === tabId)
  return tab ? <TabIcon sessionId={beside} tab={tab} size={size} /> : <Sticker kind="globe" size={size} flat={false} />
}
