import { useMutation } from "@tanstack/react-query"
import { useMode, usePage } from "@veynode/navigation/react"
import { canSend, type Params } from "@veynode/protocol"
import { Spinner } from "@veynode/ui"
import { type ComponentProps, useEffect, useRef } from "react"

import { usePlace, usePlaces } from "../../data/node"
import { isPlaceHeld, showsDesktop } from "../../data/nodes"
import { useAppNavigator } from "../../navigation"
import { NotConnected } from "../../shell/NotConnected"
import { BackButton } from "../../shell/Page"
import { useRoom } from "../../shell/Sheet"
import { useFullScreen } from "../../shell/use-full-screen"
import { tell } from "../../shell/tell"
import { useOpenTabThere } from "../../shell/server-sign-in"
import { isApart } from "../../data/apart"
import { useTabKeys } from "../../shell/use-shortcuts"
import { besideOf, BesideContext } from "./beside"
import { BlankPage } from "./BlankPage"
import { carry, land, putBack } from "./carrying"
import { FullButton } from "./FullButton"
import { contentOf, type FromAbove } from "./kinds"
import { diskOf, offeredAlone } from "./offers"
import { useLinks } from "./links"
import { TabPanel } from "./grid/TabPanel"
import { offeredApps } from "./offered-apps"
import { Panes } from "./Panes"
import { canTake, globalOf, sendTab } from "./send-tab"
import { fitted, inCorner, sidesFor } from "./split"
import { MOVE_TO_CHAT, paramOf, splitPlaces } from "./tab-menu"
import { useBenchZone } from "./use-bench-zone"
import { TabBar } from "./TabBar"
import { type GlobalTab, isBlank, useBringGlobalTab } from "./global-tabs"
import { useGlobalTabs } from "./use-global"

/** The tabs that belong to no chat, as a browser has them: those of all computers in one strip, or in several panes. */
export function GlobalPage(fromAbove: FromAbove) {
  const { backTo, goBack, active } = usePage()
  const phone = useMode() === "stack"
  const navigator = useAppNavigator()
  const { tabs, front, isComing, panes, layout, used, ...global } = useGlobalTabs()
  useTabKeys({
    ids: panes.find(({ id }) => id === used)?.tabs.map(({ key }) => key) ?? [],
    front: front?.key,
    isShown: active,
    select: global.select,
    onNew: global.addBlank,
    onClose: (key) => global.close([key]),
  })
  const full = useFullScreen(active && !phone && tabs.length > 0)
  /** The tab that is held outside the strips. */
  const held = useRef<string>(undefined)
  const page = useRef<HTMLDivElement>(null)
  const room = useRoom(page, true) ?? { columns: 1, rows: 1 }
  const drawn = fitted(layout, room)
  const sidesOf = (key: string, pane: number) =>
    global.canSplit(key, pane) ? sidesFor({ layout, used }, key, pane, room) : []
  const bring = useBringGlobalTab()
  useBenchZone({
    joins: ({ sessionId, tab }) => {
      const to = globalOf(sessionId, tab)
      // Another window has it, and this one is to.
      if (to === sessionId) return () => bring(to)(tab.id)
      if (to === undefined || !canTake(sessionId, tab, to)) return null
      return () => void sendTab(sessionId, tab, to).then(bring(to)).catch(tell)
    },
    idOf: ({ sessionId, tab }) =>
      isBlank(tab.id) ? tab.id : tabs.find(({ key }) => key === paramOf(sessionId, tab.id))?.key,
    panes: page,
    sidesOf,
    onLand: (key, { pane, side }) => (side ? global.splitOff(key, side, pane) : global.moveOver(key, pane)),
  })
  const links = useLinks(front?.sessionId ?? "")
  const use = (pane: number) => {
    const key = panes.find(({ id }) => id === pane)?.front?.key
    if (used !== pane && key !== undefined) global.select(key)
  }
  // As in BenchPage: a press in an App or a web page is not told, but that the focus went there.
  useEffect(() => {
    const left = () => {
      const { activeElement } = document
      const pane = activeElement?.matches("iframe") && activeElement.closest<HTMLElement>("[data-pane]")
      const web = activeElement?.matches("webview") && tabs.find(({ tab }) => activeElement.id === tab.id)
      if (web && web.key !== front?.key) return global.select(web.key)
      if (pane) use(Number(pane.dataset.pane))
    }
    window.addEventListener("blur", left)
    return () => window.removeEventListener("blur", left)
  })
  const places = (key: string) => [
    ...splitPlaces({ layout, used }, key, sidesOf, global),
    ...(tabs.some((one) => one.key === key && canSend(one.tab))
      ? [{ label: MOVE_TO_CHAT, onChoose: () => navigator.openOverlay("move-tab", { param: key }) }]
      : []),
  ]
  return (
    <div
      ref={page}
      data-full-view={full.on ? "" : undefined}
      data-keeps-clear=""
      className="relative flex h-full min-h-0 min-w-0 flex-1 bg-background"
      onClick={links}
    >
      <Panes layout={drawn} onResize={global.resize}>
        {({ id }) => {
          const nth = panes.findIndex((pane) => pane.id === id)
          const { tabs: its = [], front: shown } = panes[nth] ?? {}
          const beside = phone ? undefined : besideOf({ layout, used }, id, sidesOf("", id))
          return (
            <div
              key={id}
              data-pane={id}
              className="flex min-h-0 min-w-0 flex-1 flex-col"
              onPointerDownCapture={() => use(id)}
              onFocusCapture={() => use(id)}
            >
              <TabBar
                label={panes.length === 1 ? "Tabs" : `Pane ${nth + 1}`}
                about={undefined}
                back={nth === 0 && phone && backTo && <BackButton onClick={goBack} />}
                corner={!phone && tabs.length > 0 && id === inCorner(drawn) && <FullButton {...full} />}
                tabs={its}
                active={shown?.key}
                canReopen={global.canReopen}
                onNew={global.addBlank}
                onUse={() => use(id)}
                onSelect={global.select}
                onClose={global.close}
                onMove={global.move}
                onReopen={global.reopen}
                places={phone ? undefined : places}
                onCarry={
                  phone
                    ? undefined
                    : (key, at) => {
                        const one = at && tabs.find((tab) => tab.key === key)
                        held.current = one?.key
                        if (one) carry(one, at)
                        else putBack()
                      }
                }
                onLand={() => {
                  const key = held.current
                  let isElsewhere = false
                  const landed = land(() => {
                    if (key !== undefined) global.letGo(key)
                    // As in a browser: a window for tabs goes with its last one, which another window has now.
                    if (isElsewhere && isApart && tabs.length === 1) window.close()
                  })
                  isElsewhere = true
                  return landed
                }}
              />
              <div data-content="" className="flex min-h-0 flex-1 flex-col">
                {isComing && id === used ? (
                  <Waiting />
                ) : shown && !isBlank(shown.key) ? (
                  <BesideContext
                    key={shown.key}
                    value={
                      beside && {
                        put: (tabId, joins) => global.putBeside(paramOf(shown.sessionId, tabId), beside, joins),
                        has: (tabId) => {
                          const key = paramOf(shown.sessionId, tabId)
                          return panes.some((one) => one.id !== id && one.tabs.some((tab) => tab.key === key))
                        },
                      }
                    }
                  >
                    <InTab {...shown} fromAbove={fromAbove} />
                  </BesideContext>
                ) : (
                  <Blank onReopen={tabs.length === 0 && global.canReopen ? global.reopen : undefined} />
                )}
              </div>
            </div>
          )
        }}
      </Panes>
    </div>
  )
}

function InTab({ sessionId, tab, fromAbove }: GlobalTab & { fromAbove: FromAbove }) {
  const session = usePlace(sessionId).view.global?.session
  return (
    <TabPanel sessionId={sessionId} tab={tab}>
      {session && contentOf(tab, session, fromAbove)}
    </TabPanel>
  )
}

const Waiting = () => (
  <div className="grid flex-middle place-items-center">
    <Spinner />
  </div>
)

/** Opens a tab on any of the computers, whose `global` session says which. `opening`: as in `useOpeningTab`. */
function useOpeningGlobalTab() {
  const bring = useBringGlobalTab()
  const { mutate, isPending, variables } = useMutation({
    mutationFn: useOpenTabThere(),
    onMutate: ({ sessionId }) => bring(sessionId),
    onSuccess: (id, _params, bringIt) => bringIt(id),
  })
  return {
    open: (sessionId: string, what: object) => mutate({ sessionId, ...what } as Params<"bench/open">),
    opening: isPending ? variables : undefined,
  }
}
/** What can be opened on each of the computers that are there. */
function Blank({ onReopen }: Pick<ComponentProps<typeof BlankPage>, "onReopen">) {
  const places = usePlaces()
  const { open, opening } = useOpeningGlobalTab()
  const those = places
    .filter(isPlaceHeld)
    .flatMap((place) => (place.view.global ? [{ place, sessionId: place.view.global.session.id }] : []))
  if (those.length > 0)
    return (
      <BlankPage
        groups={those.map(({ place, sessionId }) => {
          const hasWeb = place.view.webEngines !== undefined
          return {
            sessionId,
            place: those.length > 1 ? place : undefined,
            offers: offeredAlone({ disk: diskOf(place), hasDesktop: showsDesktop(place), hasWeb }),
            apps: offeredApps(place.view.servers, true),
            hasWeb,
          }
        })}
        opening={opening}
        onOpen={open}
        onReopen={onReopen}
      />
    )
  return <NotConnected main />
}
