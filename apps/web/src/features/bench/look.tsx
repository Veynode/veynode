import { type BenchTab, isLocalAddress, type OwnApp, type PageIcon, serverOfKey } from "@veynode/protocol"
import { defaultColor, fileSticker, paintOf, paints, Sticker, type StickerKind } from "@veynode/ui"

import { sameList } from "../../data/by-frame"
import { nodes, useOfNodes, usePlace, usePlaceWith } from "../../data/node"
import type { Place } from "../../data/nodes"
import { AgentIcon } from "../../shell/AgentIcon"
import { SessionAppIcon } from "../../shell/AppIcon"
import { ComputerIcon, computerPaint } from "../../shell/ComputerIcon"
import { homeOf, isTrash, nameOf } from "./disk/where"
import { splitPath } from "./paths"
import { useChatOf } from "./use-chats-in"

export const ownApps: Record<OwnApp, { title: string; sticker: StickerKind }> = {
  git: { title: "Git", sticker: "git" },
}

export type Tab<K extends BenchTab["kind"]> = Extract<BenchTab, { kind: K }>

/** A dev server's port says more than that it is on this computer. */
const hostOf = (url: string) => {
  if (!URL.canParse(url)) return ""
  const { host, port, pathname } = new URL(url)
  return isLocalAddress(url) && port ? `localhost:${port}` : host || pathname
}

/** What a tab of each kind is called, and its icon. What is in it is in `kinds.tsx`: a tab that is dragged does without that. */
const looks: {
  [K in BenchTab["kind"]]: {
    title: (tab: Tab<K>) => string
    sticker: (tab: Tab<K>) => StickerKind | undefined
  }
} = {
  blank: { title: () => "New tab", sticker: () => undefined },
  details: { title: () => "Details", sticker: () => "info" },
  plan: { title: () => "Plan", sticker: () => "newChat" },
  subagent: { title: (tab) => tab.title || "Subagent", sticker: () => "workflow" },
  file: { title: ({ path }) => splitPath(path)[0], sticker: ({ path }) => fileSticker(path) },
  disk: {
    title: ({ path }) => (isTrash(path) ? "Trash" : nameOf(path)),
    sticker: ({ path }) => (isTrash(path) ? "trash" : "folder"),
  },
  files: { title: () => "Files", sticker: () => "folder" },
  desktop: { title: () => "Desktop", sticker: () => "monitor" },
  screen: { title: ({ name }) => name, sticker: () => "monitor" },
  web: {
    title: ({ url, title, signIn }) => (signIn && `Sign in to ${signIn.server}`) || title || hostOf(url) || "Browser",
    sticker: () => "globe",
  },
  own: { title: ({ app }) => ownApps[app].title, sticker: ({ app }) => ownApps[app].sticker },
  // Its server's icon: see `TabIcon`.
  app: { title: (tab) => tab.title, sticker: () => undefined },
  chat: { title: (tab) => tab.title, sticker: () => "newChat" },
  terminal: { title: (tab) => tab.title, sticker: () => "terminal" },
  far_terminal: { title: (tab) => tab.title, sticker: () => "terminal" },
  far: {
    title: ({ is }) => (is === "web" ? "Browser" : "Terminal"),
    sticker: ({ is }) => (is === "web" ? "globe" : "terminal"),
  },
}

/** A computer that is newer than this page may have one of a kind that came later. */
const later = { title: () => "New kind of tab", sticker: () => undefined }
const lookOf = <K extends BenchTab["kind"]>(tab: Tab<K>) => looks[tab.kind as K] ?? later

/** Beside a chat a screen is the one of its computer. In Global, which has those of all of them, it is called as that. */
const isInGlobal = ({ view }: Place, sessionId: string) => view.global?.session.id === sessionId

/** The computer whose folder it shows, if that is still in the account. */
export const diskPlaceOf = (sessionId: string, { of }: Tab<"disk">): Place | undefined =>
  of === undefined ? nodes.of(sessionId) : nodes.at(of)

/** The tab on its own computer that one beside a chat leads to. Undefined: it is closed there, or nobody knows now. */
function farOf({ of, tab }: Tab<"far">): BenchTab | undefined {
  const { node, view } = nodes.of(of)
  return node.has(of) ? view.global?.bench.tabs.find(({ id }) => id === tab) : undefined
}

export function titleOf(sessionId: string, tab: BenchTab): string {
  if (tab.kind === "desktop") {
    const place = nodes.of(sessionId)
    if (isInGlobal(place, sessionId)) return place.name
  }
  if (tab.kind === "screen") {
    const place = nodes.of(tab.of)
    if (place.node.has(tab.of)) return place.name
  }
  if (tab.kind === "far") {
    const there = farOf(tab)
    const place = nodes.of(tab.of)
    return `${lookOf(there ?? tab).title((there ?? tab) as never)} · ${place.node.has(tab.of) ? place.name : tab.name}`
  }
  if (tab.kind === "disk") {
    const place = diskPlaceOf(sessionId, tab)
    if (place && tab.path === homeOf(place)) return place.name
    // Every computer has a Downloads. Of the person's own one, or the chat's, it goes without saying.
    const own = nodes.of(sessionId)
    const isUsual = isInGlobal(own, sessionId) ? place?.isHere : place === own
    if (place && !isUsual && nodes.view().places.length > 1)
      return `${isTrash(tab.path) ? "Trash" : nameOf(tab.path)} · ${place.name}`
  }
  // Another computer's may be called as one of this one's is.
  if (tab.kind === "app") {
    const { of } = serverOfKey(tab.server)
    const place = of === undefined ? undefined : nodes.at(of)
    if (place) return `${tab.title} · ${place.name}`
  }
  return lookOf(tab).title(tab as never)
}

/** What these are called now: a page or a terminal of another computer says that itself, and no tab here changes then. */
export function useTitles(tabs: { sessionId: string; tab: BenchTab }[]): string[] {
  return useOfNodes(() => tabs.map(({ sessionId, tab }) => titleOf(sessionId, tab)), sameList)
}

/** The colour of a tab's sticker, for what lies under it. */
export function useTint(tab: BenchTab, sessionId: string): string {
  const read = () => tintOf(tab, sessionId)
  return useOfNodes(read)
}

function tintOf(tab: BenchTab, sessionId: string): string {
  if (tab.kind === "app") return paintOf(serverOfKey(tab.server).name)[0]
  if (tab.kind === "screen") {
    const place = nodes.of(tab.of)
    if (place.node.has(tab.of)) return computerPaint(place)
  }
  if (tab.kind === "desktop") {
    const place = nodes.of(sessionId)
    if (place.node.has(sessionId)) return computerPaint(place)
  }
  const kind = lookOf(tab).sticker(tab as never)
  return kind ? paints[defaultColor[kind]][0] : "transparent"
}

/** A tab's icon. A blank one has none. */
export function TabIcon({ sessionId, tab, size }: { sessionId: string; tab: BenchTab; size: number }) {
  if (tab.kind === "app") return <SessionAppIcon sessionId={sessionId} server={tab.server} size={size} />
  if (tab.kind === "desktop") return <DesktopIcon sessionId={sessionId} size={size} />
  if (tab.kind === "screen") return <ScreenIcon of={tab.of} size={size} />
  if (tab.kind === "far") return <FarIcon tab={tab} size={size} />
  if (tab.kind === "chat") return <ChatIcon sessionId={sessionId} tab={tab} size={size} />
  // The page's own as soon as it is known, in the place of the globe.
  if (tab.kind === "web" && tab.icon) return <SiteIcon icon={tab.icon} size={size} />
  const kind = lookOf(tab).sticker(tab as never)
  return kind && <Sticker kind={kind} size={size} flat={false} />
}

/** Its agent's mark. A side chat has the same agent as the chat it is beside, and the mark says nothing there. */
function ChatIcon({ sessionId, tab, size }: { sessionId: string; tab: Tab<"chat">; size: number }) {
  const chat = useChatOf(sessionId, tab)
  if (!chat) return <Sticker kind="newChat" size={size} flat={false} />
  // It fills its square, and a sticker does not.
  return (
    <span className="grid flex-none place-items-center" style={{ width: size, height: size }}>
      <AgentIcon agent={chat.agent} size={size * 0.8} />
    </span>
  )
}

/** Turned from dark to light or back, in the same hue. */
const SEEN = {
  dark: "dark:invert dark:hue-rotate-180",
  light: "invert hue-rotate-180 dark:invert-0 dark:hue-rotate-0",
}

/** As the site has drawn it, and no sticker. Only what would not be seen on the app's ground is turned from dark to light. */
function SiteIcon({ icon: { png, ink }, size }: { icon: PageIcon; size: number }) {
  return (
    <img
      src={png}
      alt=""
      decoding="sync"
      className={`pointer-events-none shrink-0 object-contain ${ink ? SEEN[ink] : ""}`}
      // As large as the drawing of a sticker of this size.
      style={{ width: size, height: size, padding: size / 10 }}
    />
  )
}

function FarIcon({ tab, size }: { tab: Tab<"far">; size: number }) {
  const there = useOfNodes(() => farOf(tab))
  if (there?.kind === "web" && there.icon) return <SiteIcon icon={there.icon} size={size} />
  return <Sticker kind={tab.is === "web" ? "globe" : "terminal"} size={size} flat={false} />
}

function ScreenIcon({ of, size }: { of: string; size: number }) {
  const place = usePlaceWith(of)
  return place ? <ComputerIcon place={place} size={size} /> : <Sticker kind="monitor" size={size} flat={false} />
}

function DesktopIcon({ sessionId, size }: { sessionId: string; size: number }) {
  const place = usePlace(sessionId)
  if (isInGlobal(place, sessionId)) return <ComputerIcon place={place} size={size} />
  return <Sticker kind="monitor" size={size} flat={false} />
}
