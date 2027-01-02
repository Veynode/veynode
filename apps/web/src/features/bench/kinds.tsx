import { type BenchTab, OWN_APPS, type Config, type OwnApp, type Session } from "@veynode/protocol"
import { Spinner, type StickerKind } from "@veynode/ui"
import type { ComponentType, ReactNode } from "react"

import { later } from "../../shell/later"
import { Empty } from "../../shell/Page"
import { AppTab, OwnTab } from "./AppTab"
import { ChatTab } from "./chat/ChatTab"
import { homeOf } from "./disk/where"
import { DiskTab } from "./disk/DiskTab"
import { FarTab } from "./FarTab"
import { DetailsTab } from "./details/DetailsTab"
import { PlanTab } from "./chat/PlanTab"
import { SubagentTab } from "./chat/SubagentTab"
import { FileTab } from "./file/FileTab"
import { KeepsChanged } from "./file/KeepsChanged"
import { FilesTab } from "./files/FilesTab"
import type { Place } from "../../data/nodes"
import { canBrowse } from "./disk/queries"
import { ownApps, type Tab } from "./look"
import { SignInTab } from "./SignInTab"
import { TabTakeover } from "./TabTakeover"
import { BackToTerminal, PageToSignIn } from "./terminal/PageToSignIn"
import { TerminalTab } from "./terminal/TerminalTab"

const WebTab = later(
  async () => (await import("./web/WebTab")).WebTab,
  <div className="grid flex-middle place-items-center">
    <Spinner />
  </div>,
)

/** What a feature over the bench draws in it. The bench may not import that: the page gets it from its route. */
export type FromAbove = { Desktop: ComponentType<{ session: Session; screen?: Tab<"screen"> }> }

/** What is in a tab of each kind. What it is called is in `look.tsx`. */
const contents: { [K in BenchTab["kind"]]: (tab: Tab<K>, session: Session, fromAbove: FromAbove) => ReactNode } = {
  // What it can become is the page's to say.
  blank: () => null,
  details: (_, session) => <DetailsTab key={session.id} session={session} />,
  plan: (_, session) => <PlanTab key={session.id} session={session} />,
  subagent: (tab, session) => <SubagentTab key={`${session.id}-${tab.id}`} session={session} tab={tab} />,
  file: (tab, session) => (
    <>
      {tab.preview && <KeepsChanged session={session} tab={tab} />}
      <FileTab key={`${session.id}-${tab.path}`} session={session} path={tab.path} isTab />
    </>
  ),
  disk: (tab, session) => <DiskTab key={`${session.id}-${tab.id}`} session={session} tab={tab} />,
  files: (_, session) => <FilesTab key={session.id} session={session} />,
  desktop: (_, session, { Desktop }) => <Desktop key={session.id} session={session} />,
  screen: (tab, session, { Desktop }) => <Desktop key={`${session.id}-${tab.id}`} session={session} screen={tab} />,
  web: (tab, session) => (
    <>
      <TabTakeover session={session} tabId={tab.id} />
      <BackToTerminal session={session} tabId={tab.id} />
      {tab.signIn && <SignInTab session={session} tab={tab} signIn={tab.signIn} />}
      {(!tab.signIn || tab.signIn.is === "going") && (
        <WebTab key={`${session.id}-${tab.id}`} session={session} tab={tab} />
      )}
    </>
  ),
  own: (tab, session) => (
    <OwnTab key={`${session.id}-${tab.app}`} session={session} tab={tab} title={ownApps[tab.app].title} />
  ),
  app: (tab, session) => <AppTab key={tab.appId} session={session} tab={tab} />,
  chat: (tab, session) => <ChatTab key={tab.id} session={session} tab={tab} />,
  terminal: (tab, session) => (
    <>
      <TabTakeover session={session} tabId={tab.id} />
      <PageToSignIn session={session} terminal={tab.id} />
      <TerminalTab key={tab.id} session={session} tab={tab} />
    </>
  ),
  far_terminal: (tab, session, fromAbove) => (
    <FarTab key={tab.id} tab={tab} chat={session} draw={(there, its) => contentOf(there, its, fromAbove)} />
  ),
  far: (tab, session, fromAbove) => (
    <FarTab key={tab.id} tab={tab} chat={session} draw={(there, its) => contentOf(there, its, fromAbove)} />
  ),
}

export const contentOf = (tab: BenchTab, session: Session, fromAbove: FromAbove): ReactNode =>
  // One of a kind that came later than this page: see `lookOf`.
  tab.kind in contents ? (
    contents[tab.kind](tab as never, session, fromAbove)
  ) : (
    <Empty title="This tab needs a newer Veynode" />
  )

export type Offer = {
  what:
    | { kind: "terminal" | "chat" | "details" | "files" | "desktop" | "web" }
    | { kind: "own"; app: OwnApp }
    | { kind: "screen"; of: string; name: string }
    | { kind: "far"; of: string; name: string; what: { kind: "terminal" | "web" } }
    | { kind: "disk"; path: string; of?: string | undefined }
  title: string
  sticker: StickerKind
}

const sideChat: Offer = { what: { kind: "chat" }, title: "Side chat", sticker: "newChat" }

/** What shows or asks about the conversation or its folder, and is not a thing of a computer. */
export const isOfSession = ({ what }: Offer): boolean =>
  what.kind === "details" || what.kind === "own" || what.kind === "chat"

const desktop: Offer = {
  what: { kind: "desktop" },
  title: "Desktop",
  sticker: "monitor",
}

const web: Offer = {
  what: { kind: "web" },
  title: "Browser",
  sticker: "globe",
}

const terminal: Offer = {
  what: { kind: "terminal" },
  title: "Terminal",
  sticker: "terminal",
}

/** The screen of another computer beside a chat. `of`: its Global. */
export const screenOf = (of: string, name: string): Offer => ({ ...desktop, what: { kind: "screen", of, name } })

/** What runs on another computer, beside a chat. `place`: that one, which has said what its Global is. */
export function farFrom({ name, view: { global, webEngines } }: Place): Offer[] {
  if (!global) return []
  const of = global.session.id
  return [terminal, ...(webEngines === undefined ? [] : [web])].map((offer) => ({
    ...offer,
    what: { kind: "far", of, name, what: { kind: offer === web ? "web" : "terminal" } },
  }))
}

/**
 * The files of a whole computer, for the person only. `beside`: the chat's computer, where it is beside a chat, and the
 * folder it begins with there. Nothing where one of them is too old.
 */
export function diskOf(place: Place, beside?: { own: Place; path: string }): Offer[] {
  const path = beside?.own === place ? beside.path : homeOf(place)
  if (path === undefined || !canBrowse(place) || (beside && !canBrowse(beside.own))) return []
  if (beside && beside.own !== place && place.device === undefined) return []
  const of = beside && beside.own !== place ? { of: place.device } : {}
  return [{ what: { kind: "disk", path, ...of }, title: "Files", sticker: "folder" }]
}

/** What a blank page of Global can become, besides an App. */
export const offeredAlone = ({
  disk,
  hasDesktop,
  hasWeb,
}: {
  disk: Offer[]
  hasDesktop: boolean
  hasWeb: boolean
}): Offer[] => [...disk, terminal, ...(hasWeb ? [web] : []), ...(hasDesktop ? [desktop] : [])]

/**
 * What a blank page can become. A side chat needs an agent, a desktop one that can be shown here, and pages something
 * there that shows them.
 */
export const offered = (
  config: Pick<Config, OwnApp>,
  { disk, hasAgent, hasDesktop, hasWeb }: { disk: Offer[]; hasAgent: boolean; hasDesktop: boolean; hasWeb: boolean },
): Offer[] => [
  { what: { kind: "details" }, title: "Details", sticker: "info" },
  // Of a computer that is too old for the others there are only those of the chat.
  ...(disk.length > 0 ? disk : [{ what: { kind: "files" as const }, title: "Files", sticker: "folder" as const }]),
  ...OWN_APPS.filter((app) => config[app]).map((app) => ({ what: { kind: "own" as const, app }, ...ownApps[app] })),
  ...(hasAgent ? [sideChat] : []),
  terminal,
  ...(hasWeb ? [web] : []),
  ...(hasDesktop ? [desktop] : []),
]
