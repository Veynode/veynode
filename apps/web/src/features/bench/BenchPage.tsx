import { useMode, usePage } from "@veynode/navigation/react"
import { chatTabId, isOnScreen, type Session, tabOfTakeover } from "@veynode/protocol"
import { Button, Notice, Spinner } from "@veynode/ui"
import { useEffect, useRef } from "react"

import { useAnySession, usePlace } from "../../data/node"
import { useOfSession } from "../../data/use-session"
import { useAppNavigator } from "../../navigation"
import { NoChat, NotConnected } from "../../shell/NotConnected"
import { BackButton, Empty } from "../../shell/Page"
import { Below, useBelowHost, useRoom } from "../../shell/Sheet"
import { useFullScreen } from "../../shell/use-full-screen"
import { useTabKeys } from "../../shell/use-shortcuts"
import { appAskIn } from "./app-ask"
import { BenchPane } from "./BenchPane"
import { BenchToggle } from "./BenchToggle"
import { besideOf } from "./beside"
import { BlankBeside } from "./BlankBeside"
import { carry, land, putBack } from "./carrying"
import { canTake } from "./send-tab"
import { FullButton } from "./FullButton"
import type { FromAbove } from "./kinds"
import { Panes } from "./Panes"
import {
  BELOW_SHARE,
  countOf,
  fitted,
  foldedIn,
  inCorner,
  isOnlyBelow as hasOnlyBelow,
  type Pane,
  type Path,
  sidesFor,
} from "./split"
import { DELETE_CHAT, MOVE_TO_CHAT, MOVE_TO_GLOBAL, paramOf, RENAME_CHAT, splitPlaces } from "./tab-menu"
import { useReopenedChat } from "./chat/use-reopened-chat"
import { useBenchZone } from "./use-bench-zone"
import { useChatsIn } from "./use-chats-in"
import { useSendTab } from "./use-send-tab"
import { useBenchTabs } from "./use-tabs"
import { LeaveFull } from "./use-talk"

/** Beside a session: its tabs, which the node keeps, in one pane or in several. */
export function BenchPage(fromAbove: FromAbove) {
  const { entry, backTo, goBack, active } = usePage()
  const sessionId = entry.params.sessionId ?? ""
  const phone = useMode() === "stack"
  const back = phone && backTo && <BackButton onClick={goBack} />
  const place = usePlace(sessionId)
  const { status, agents } = place.view
  const loaded = useOfSession(sessionId, (view) => view.loaded)
  const appAsk = useOfSession(sessionId, (view) => appAskIn(view))
  const bench = useBenchTabs(sessionId, { isBench: true })
  const navigator = useAppNavigator()
  const { tabs, panes, layout, used, front, select } = bench
  const frontAsks = useOfSession(
    sessionId,
    (view) => front?.kind === "app" && appAskIn(view, front.appId) !== undefined,
  )
  const session = useAnySession(sessionId)
  const chats = useChatsIn(sessionId)
  useReopenedChat(sessionId)
  /** There is no chat and no terminal beside them: they have the page. */
  const isAlone = session?.onlyTabs !== undefined

  const full = useFullScreen(active && !phone && tabs.length > 0)
  const section = useRef<HTMLElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const host = useBelowHost()
  const measured = useRoom(section, isAlone)
  const room = measured ?? { columns: 1, rows: 1, below: false }
  // Without room for them side by side, they stand one above the other until there is.
  // So does the pane under the chat without room there, and one that is all there is where the bench fills the screen.
  const isAllBelow = hasOnlyBelow(bench)
  const below = room.below && !(full.on && isAllBelow) ? bench.below : undefined
  const isFolded = bench.below !== undefined && !below
  const drawn = fitted(isFolded ? foldedIn(bench) : layout, room)
  const isOnlyBelow = below !== undefined && isAllBelow
  const resize = (path: Path, share: number) => {
    if (!isFolded) return bench.resize(path, share)
    const [, ...rest] = path
    if (path.length === 0) bench.resizeBelow(1 - share)
    else bench.resize(rest, share)
  }
  const columns = countOf(drawn, true)

  /** Where the tab can get a pane of its own beside this one. */
  const sidesOf = (tab: string, pane: number) => sidesFor(bench, tab, pane, room)
  useBenchZone({
    idOf: (held) => (held.sessionId === sessionId ? held.tab.id : undefined),
    panes: box,
    sidesOf,
    onLand: (id, { pane, side }) => (side ? bench.splitOff(id, side, pane) : bench.moveOver(id, pane)),
    joins: ({ sessionId: from, tab }) => (canTake(from, tab, sessionId) ? () => send(from, tab, sessionId) : null),
    under: { host, onLand: room.below && !bench.below ? bench.moveBelow : undefined },
  })
  const send = useSendTab()
  /** The tab that is held outside the strips. */
  const held = useRef<string>(undefined)

  useTabKeys({
    ids: panes.find(({ id }) => id === used)?.tabs.map(({ id }) => id) ?? [],
    front: front?.id,
    isShown: active,
    select,
    onNew: () => bench.addBlank(used),
    onClose: (id) => bench.close([id]),
  })

  const use = (pane: number) => {
    const id = panes.find((one) => one.id === pane)?.front?.id
    if (used !== pane && id !== undefined) select(id)
  }
  // A press in an App is the App's own to hear. That the focus went there is all the page is told.
  useEffect(() => {
    const left = () => {
      const { activeElement } = document
      const pane = activeElement?.matches("iframe") && activeElement.closest<HTMLElement>("[data-pane]")
      // One that this window has itself is not in the pane, but over it.
      const web = activeElement?.matches("webview") && tabs.find(({ id }) => activeElement.id === id)
      if (web) place.node.keepTab(sessionId, web.id)
      if (web && web.id !== front?.id) return select(web.id)
      if (!pane) return
      const pressed = panes.find(({ id }) => id === Number(pane.dataset.pane))?.front
      if (pressed) place.node.keepTab(sessionId, pressed.id)
      use(Number(pane.dataset.pane))
    }
    window.addEventListener("blur", left)
    return () => window.removeEventListener("blur", left)
  })

  const places = (id: string) => {
    const chat = chats.find((one) => chatTabId(one.id) === id)?.id
    return [
      ...splitPlaces(bench, id, sidesOf, { ...bench, moveBelow: room.below ? bench.moveBelow : undefined }),
      ...(bench.canLeave(id)
        ? [
            ...(bench.canGoGlobal(id) ? [{ label: MOVE_TO_GLOBAL, onChoose: () => bench.toGlobal(id) }] : []),
            {
              label: MOVE_TO_CHAT,
              onChoose: () => navigator.openOverlay("move-tab", { param: paramOf(sessionId, id) }),
            },
          ]
        : []),
      ...(chat === undefined
        ? []
        : [
            { label: RENAME_CHAT, onChoose: () => navigator.openOverlay("rename", { param: chat }) },
            { label: DELETE_CHAT, onChoose: () => navigator.openOverlay("delete-chat", { param: chat }) },
          ]),
    ]
  }
  // What it waits for is what the person is at. An App in front asks for itself, whoever else waits.
  const takeover = session?.takeover
  const isAtIt =
    frontAsks ||
    (takeover !== undefined &&
      takeover.requestId === session?.asking?.requestId &&
      (front?.kind === "desktop" ? isOnScreen(takeover) : front !== undefined && tabOfTakeover(takeover) === front.id))

  const drawPane =
    (session: Session) =>
    ({ id }: Pane) => {
      const nth = panes.findIndex((pane) => pane.id === id)
      const pane = panes[nth]!
      const beside = phone ? undefined : besideOf(bench, id, sidesOf("", id))
      return (
        <BenchPane
          key={id}
          id={id}
          label={
            id === below?.pane.id
              ? "Below the chat"
              : panes.length === 1
                ? isAlone
                  ? "Tabs"
                  : "Bench"
                : `Pane ${nth + 1}`
          }
          session={session}
          tabs={pane.tabs}
          front={pane.front}
          fromAbove={fromAbove}
          besides={
            beside && {
              put: (tabId, joins) => bench.putBeside(tabId, beside, joins),
              has: (tabId) => panes.some((one) => one.id !== id && one.tabs.some((tab) => tab.id === tabId)),
            }
          }
          back={nth === 0 && back}
          corner={
            !phone &&
            id === (isOnlyBelow ? below.pane.id : inCorner(drawn)) && (
              <>
                {tabs.length > 0 && <FullButton {...full} />}
                {/* The bench's own button is there. */}
                {!full.on && !isAlone && <div className="w-9 flex-none @min-[720px]:hidden" />}
              </>
            )
          }
          notice={
            nth === 0 &&
            session.status === "waiting" &&
            !isAtIt && (
              // Only where the bench covers the conversation: beside it the question itself is there to see.
              <Notice className={`mx-3 my-2 ${full.on ? "" : "@min-[720px]:hidden"}`}>
                <span className="min-w-0 flex-1 truncate">
                  {appAsk ? "An App" : (agents.find((agent) => agent.id === session.agent)?.name ?? session.agent)} is
                  waiting for your answer
                </span>
                <Button size="sm" onClick={full.on ? full.toggle : goBack}>
                  Show
                </Button>
              </Notice>
            )
          }
          empty={
            bench.gone && !pane.front ? (
              <Empty title="This tab was closed" sticker="tabs" state="gone" />
            ) : (
              <BlankBeside
                session={session}
                opening={bench.opening}
                onOpen={(_, what) => bench.open({ ...what, instead: (pane.front ?? front)?.id })}
                onReopen={tabs.length === 0 && bench.canReopen ? bench.reopen : undefined}
              />
            )
          }
          canReopen={bench.canReopen}
          onUse={() => use(id)}
          onNew={() => bench.addBlank(id)}
          onSelect={select}
          onClose={bench.close}
          onMove={bench.move}
          onReopen={bench.reopen}
          places={phone ? undefined : places}
          onCarry={
            phone
              ? undefined
              : (id, at) => {
                  const tab = at && tabs.find((one) => one.id === id)
                  held.current = tab?.id
                  if (tab) carry({ sessionId, tab }, at)
                  else putBack()
                }
          }
          onLand={() => {
            const tab = held.current
            return land(() => tab !== undefined && bench.letGo([tab]))
          }}
        />
      )
    }

  return (
    <section
      ref={section}
      data-slot="bench"
      data-keeps-clear=""
      aria-label="Bench"
      data-columns={columns > 1 ? columns : undefined}
      data-only-below={isOnlyBelow ? "" : undefined}
      data-only-tabs={isAlone ? "" : undefined}
      data-full-view={full.on ? "" : undefined}
      className="flex h-full min-h-0 min-w-0 flex-1 flex-col bg-background"
    >
      {!phone && !full.on && !isAlone && (
        // Only where the bench covers the session, and at the place of the session's own, which is there to press beside it.
        <div
          data-covering=""
          className="absolute top-[var(--stack-inset-top,0px)] right-[max(8px,var(--stack-inset-right,0px))] z-10 flex h-(--title-bar) items-center @min-[720px]:hidden"
        >
          <BenchToggle sessionId={sessionId} />
        </div>
      )}
      {!session || !loaded ? (
        <>
          {back && (
            <div
              data-title-line=""
              className="flex flex-none pt-[calc(var(--stack-inset-top,0px)+8px)] pr-2 pl-[calc(8px+var(--title-start))]"
            >
              {back}
            </div>
          )}
          {!session ? (
            <NoChat />
          ) : status !== "online" ? (
            <NotConnected place={place} />
          ) : (
            <div className="grid flex-middle place-items-center">
              <Spinner />
            </div>
          )}
        </>
      ) : (
        <div ref={box} className="relative flex min-h-0 flex-1">
          {measured && (
            <LeaveFull value={full.on ? full.toggle : undefined}>
              {!isOnlyBelow && (
                <Panes layout={drawn} onResize={resize}>
                  {drawPane(session)}
                </Panes>
              )}
              {below && (
                <Below share={below.share} onShare={bench.resizeBelow} onReset={() => bench.resizeBelow(BELOW_SHARE)}>
                  {drawPane(session)(below.pane)}
                </Below>
              )}
            </LeaveFull>
          )}
        </div>
      )}
    </section>
  )
}
