import {
  type Config,
  type Params,
  PINNED_APPS_SINCE,
  PINNED_TOOLS,
  PINNED_TOOLS_SINCE,
  type PinnedTool,
} from "@veynode/protocol"
import type { StickerKind } from "@veynode/ui"

import { type Place, placeKey } from "../../../data/nodes"
import { offeredApps } from "../../bench/offered-apps"
import { diskOf, type Offer, offeredAlone } from "../../bench/offers"

type Chat = { kind: "chat"; key: string; id: string }
/** What opens in a tab of a computer. `detail`: what else tells it from another one with the same title there. */
type Of = { key: string; place: Place; title: string; detail?: string }
export type Tool = Of & { kind: "tool"; tool: PinnedTool; what: Offer["what"]; sticker: StickerKind }
/** `named`: as its server calls it, and so its tab. */
export type App = Of & { kind: "app"; server: string; tool: string; named: string }
/** One thing the person has on the first page. */
export type Card = Chat | Tool | App

export const chatCard = (id: string): Chat => ({ kind: "chat", key: `chat ${id}`, id })

const isTool = (kind: string): kind is PinnedTool => (PINNED_TOOLS as readonly string[]).includes(kind)

/** Whether they show the same. Not by the cards themselves: some are made anew each time, such as those of `staying`. */
export const sameCards = (a: Card[], b: Card[]): boolean =>
  a.length === b.length &&
  a.every((one, i) => {
    const other = b[i]!
    if (one.key !== other.key) return false
    if (one.kind === "chat" || other.kind === "chat") return true
    return one.place === other.place && one.title === other.title && one.detail === other.detail
  })

/** What a computer has besides its Apps, whether pinned or not. */
export function toolsOf(place: Place): Tool[] {
  const { status, protocol, global, webEngines } = place.view
  if (status !== "online" || protocol < PINNED_TOOLS_SINCE || !global) return []
  const offers = offeredAlone({ disk: diskOf(place), hasDesktop: false, hasWeb: webEngines !== undefined })
  return offers.flatMap(({ what, title, sticker }) =>
    isTool(what.kind)
      ? [{ kind: "tool", key: `tool ${placeKey(place)} ${what.kind}`, place, tool: what.kind, what, title, sticker }]
      : [],
  )
}

/** Its Apps that can be opened without a chat, whether pinned or not. */
export function appsOf(place: Place): App[] {
  const { status, protocol, servers } = place.view
  if (status !== "online" || protocol < PINNED_APPS_SINCE) return []
  const offers = offeredApps(servers, true)
  return offers.map(({ server, tool, title }) => {
    const isTwice = offers.filter((one) => one.title === title).length > 1
    return {
      kind: "app",
      key: `app ${placeKey(place)} ${server} ${tool}`,
      place,
      server,
      tool,
      named: title,
      // "Simulator" alone does not say which: its server is called "iOS Simulator".
      title: server.toLowerCase().endsWith(` ${title.toLowerCase()}`) ? server : title,
      ...(isTwice && { detail: server }),
    }
  })
}

/** Whose tools are there until the person has pinned a tool or an App on any computer: the one they sit at, if it can. */
export function startOf(places: Place[]): Place | undefined {
  const hasChosen = ({ view: { config } }: Place) => config.pinnedTools !== undefined || config.pinnedApps.length > 0
  if (places.some(hasChosen)) return undefined
  const ready = places.filter((place) => toolsOf(place).length > 0)
  return ready.find(({ isHere }) => isHere) ?? ready[0]
}

const isSame = (place: Place, other: Place | undefined) => other !== undefined && placeKey(place) === placeKey(other)

const toolsAt = (place: Place, start: Place | undefined): PinnedTool[] =>
  place.view.config.pinnedTools ?? (isSame(place, start) ? toolsOf(place).map(({ tool }) => tool) : [])

/** What is pinned on all computers that are there, in the order it was pinned in. `chats`: their ids. */
export const pinnedIn = (places: Place[], chats: string[], start: Place | undefined): Card[] => [
  ...chats.map(chatCard),
  ...places.flatMap((place) => {
    const tools = toolsAt(place, start)
    const { pinnedApps } = place.view.config
    const at = ({ server, tool }: App) => pinnedApps.findIndex((pin) => pin.server === server && pin.tool === tool)
    return [
      ...toolsOf(place)
        .filter(({ tool }) => tools.includes(tool))
        .sort((a, b) => tools.indexOf(a.tool) - tools.indexOf(b.tool)),
      ...appsOf(place)
        .filter((app) => at(app) >= 0)
        .sort((a, b) => at(a) - at(b)),
    ]
  }),
]

/** As the person put them on this device. What they never moved comes after the rest. */
export function inPlace(cards: Card[], order: string[]): Card[] {
  const at = new Map(order.map((key, i) => [key, i]))
  const of = ({ key }: Card) => at.get(key) ?? order.length
  return cards.toSorted((a, b) => of(a) - of(b))
}

/**
 * The cards that are there, each where it is: what is new comes after them, and only what the person took away goes.
 * Those of a computer that is away stay until it has said what it has.
 */
export function staying(before: Card[], now: Card[], places: Place[]): Card[] {
  const byKey = new Map(now.map((card) => [card.key, card]))
  const kept = before.flatMap((card): Card[] => {
    const same = byKey.get(card.key)
    byKey.delete(card.key)
    if (same) return [same]
    if (card.kind === "chat") return []
    const place = places.find((one) => isSame(one, card.place))
    return place && place.view.status !== "online" ? [{ ...card, place }] : []
  })
  return [...kept, ...byKey.values()]
}

/**
 * What the computers are to keep once a tool or an App is pinned or not. `start`: see `startOf`. What is there from it is
 * the person's own choice from then on, or it would go with the first thing they pin.
 */
export function changesFor(
  { place, ...card }: Tool | App,
  is: boolean,
  start: Place | undefined,
): { place: Place; change: Params<"config/set"> }[] {
  const { pinnedApps } = place.view.config
  const change: Partial<Pick<Config, "pinnedApps" | "pinnedTools">> = {}
  if (card.kind === "tool") {
    const others = toolsAt(place, start).filter((one) => one !== card.tool)
    change.pinnedTools = is ? [...others, card.tool] : others
  } else {
    const { server, tool } = card
    const others = pinnedApps.filter((pin) => pin.server !== server || pin.tool !== tool)
    change.pinnedApps = is ? [...others, { server, tool }] : others
  }
  if (!start) return [{ place, change }]
  const own = { pinnedTools: toolsAt(start, start) }
  return isSame(place, start)
    ? [{ place, change: { ...own, ...change } }]
    : [
        { place: start, change: own },
        { place, change },
      ]
}
