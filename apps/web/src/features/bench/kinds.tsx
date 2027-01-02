import { type BenchTab, OWN_APPS, type Config, type OwnApp, type Session } from "@veynode/protocol"
import { Spinner } from "@veynode/ui"
import type { ComponentType, ReactNode } from "react"

import { later } from "../../shell/later"
import { Empty } from "../../shell/Page"
import { AppTab, OwnTab } from "./AppTab"
import { ChatTab } from "./chat/ChatTab"
import { DiskTab } from "./disk/DiskTab"
import { FarTab } from "./FarTab"
import { DetailsTab } from "./details/DetailsTab"
import { PlanTab } from "./chat/PlanTab"
import { SubagentTab } from "./chat/SubagentTab"
import { FileTab } from "./file/FileTab"
import { KeepsChanged } from "./file/KeepsChanged"
import { FilesTab } from "./files/FilesTab"
import { ownApps, type Tab } from "./look"
import { desktop, type Offer, terminal, web } from "./offers"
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

const sideChat: Offer = { what: { kind: "chat" }, title: "Side chat", sticker: "newChat" }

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
