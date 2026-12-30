import { AppsContext } from "@veynode/chat"
import { type ChatApp } from "@veynode/chat/log"
import { useMode, usePage, useStackState } from "@veynode/navigation/react"
import { chatTabId } from "@veynode/protocol"
import { Button, DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@veynode/ui"
import { ChevronDownIcon, EllipsisIcon } from "lucide-react"
import { useCallback, useEffect, useRef, useState } from "react"

import { useAnySession, useNodes, usePlace } from "../../data/node"
import { isBench, sessionPages, useAppNavigator } from "../../navigation"
import { ComputerSubline, ComputerTag } from "../../shell/ComputerTag"
import { TitleBar } from "../../shell/Page"
import { useTallTop } from "../../shell/use-tall-top"
import { BenchToggle } from "../bench/BenchToggle"
import { useDropZone, within } from "../bench/carry"
import { SessionApp } from "../bench/chat/SessionApp"
import { SessionRoom } from "../bench/chat/SessionRoom"
import { useLinks } from "../bench/links"
import { canTake } from "../bench/send-tab"
import { isSeenAt } from "../bench/use-bench-zone"
import { SessionTerminal } from "../bench/terminal/SessionTerminal"
import { useSendTab } from "../bench/use-send-tab"
import { useBringTab, useOpenTab, useTabCount } from "../bench/use-tabs"
import { AddChat } from "./AddChat"
import { EmptySession } from "./EmptySession"
import { SessionIcon } from "./SessionIcon"
import { NoChat } from "../../shell/NotConnected"
import { SessionMenuItems, useSessionActions } from "./SessionActions"
import { useKeepBench } from "./session-link"
import { TitleField } from "./TitleField"
import { useAgentChoice } from "./use-agent-choice"

/**
 * An agent's session: the talk, what it does, and what it asks. An agent is a tool: the title is the work, not a name.
 * Without an agent it is a terminal, or only what is in its tabs.
 */
export function SessionPage() {
  const { entry, active, backTo, goBack } = usePage()
  const benchOpen = useStackState().stack.some(isBench)
  const sessionId = entry.params.sessionId ?? ""
  const { places } = useNodes()
  const place = usePlace(sessionId)
  const { node } = place
  const showComputer = places.length > 1
  const bringTab = useBringTab(sessionId)
  const openTab = useOpenTab(sessionId)
  const { changeAgent } = useSessionActions()
  const navigator = useAppNavigator()
  const phone = useMode() === "stack"
  const top = useTallTop()
  const [renaming, setRenaming] = useState(false)
  const session = useAnySession(sessionId)
  const hasOnlyTabs = session?.onlyTabs !== undefined
  const tabs = useTabCount(sessionId)
  useKeepBench(sessionId, active && session && !hasOnlyTabs ? benchOpen : undefined)
  const choice = useAgentChoice(session)
  const onLink = useLinks(sessionId)
  // A tab that another window holds over the talk comes here.
  const room = useRef<HTMLDivElement>(null)
  const send = useSendTab()
  useDropZone(
    "chat",
    (held, at) => {
      if (!held.isAfar || !room.current || !isSeenAt(room.current, at)) return undefined
      const { sessionId: from, tab } = held
      if (!canTake(from, tab, sessionId)) return null
      const box = within(room.current.getBoundingClientRect())
      return { key: "chat", look: "room", box, leaves: true, land: () => send(from, tab, sessionId) }
    },
    active,
  )
  const drawApp = useCallback((app: ChatApp) => <SessionApp sessionId={sessionId} app={app} />, [sessionId])

  useEffect(() => {
    if (active) node.looked(sessionId)
  }, [active, node, sessionId])

  // One that is in a tab of another session is to be seen there. What it asks by hand is in the address too.
  const isIn = session?.full ? session.parentSessionId : undefined
  useEffect(() => {
    if (isIn === undefined || !active) return
    const take = new URLSearchParams(navigator.getState().search).get("take")
    navigator.to(
      sessionPages.bench,
      { sessionId: isIn },
      { search: { tab: chatTabId(sessionId), ...(take !== null && { take }) }, replace: true },
    )
  }, [isIn, active, navigator, sessionId])

  // On a wide screen its tabs are under the title.
  const isWithoutTabs = active && !phone && hasOnlyTabs && !benchOpen
  useEffect(() => {
    if (isWithoutTabs) navigator.navigate(navigator.href(sessionPages.bench, { sessionId }), { replace: true })
  }, [isWithoutTabs, navigator, sessionId])

  if (!session)
    return (
      <div className="flex h-full min-w-0 flex-1 flex-col bg-background">
        <TitleBar title={entry.title} onBack={backTo && goBack} />
        <NoChat main />
      </div>
    )

  if (isIn !== undefined) return <div className="h-full min-w-0 flex-1 bg-background" />

  const hasNoChat = session.agent === undefined
  // On a phone whose screen goes on behind an island and the home indicator, whole bars would take much of it: the title,
  // its buttons and the composer float over the talk, and nothing is under the composer.
  const floats = phone && !hasNoChat && top.isTall
  const openDetails = () => {
    const details = node.session(sessionId).state.bench.tabs.find(({ kind }) => kind === "details")
    if (details) return bringTab()(details.id)
    if (place.view.status === "online") openTab({ kind: "details" })
    else navigator.to(sessionPages.bench, { sessionId }, { replace: benchOpen })
  }
  return (
    <div
      ref={room}
      className="flex h-full min-h-0 min-w-0 flex-1 flex-col bg-background [--title-inset:calc(var(--title-bar)+var(--stack-inset-top,0px))]"
      data-settings={floats ? "title" : undefined}
      onClick={onLink}
    >
      {/* Over a talk it has no room of its own: that goes on under it. */}
      <div className={hasNoChat ? "flex-none" : "absolute inset-x-0 top-0 z-10"}>
        <TitleBar
          ref={top.ref}
          over={!hasNoChat}
          title={session.title}
          icon={<SessionIcon session={session} size={floats ? 20 : 16} />}
          floats={floats}
          onBack={backTo && goBack}
          onTitle={() => (phone ? navigator.openOverlay("chat", { param: sessionId }) : setRenaming(true))}
          afterTitle={
            !phone && showComputer ? (
              <ComputerTag place={place} className="max-w-44 flex-none" onClick={openDetails} />
            ) : undefined
          }
          label={
            phone && showComputer ? (
              <span className={`flex min-w-0 flex-col items-start text-left ${floats ? "" : "gap-0.5"}`}>
                {floats ? (
                  <span className="max-w-full truncate text-sm leading-4.5 font-semibold">{session.title}</span>
                ) : (
                  <span className="flex max-w-full items-center gap-1">
                    <span className="truncate leading-5">{session.title}</span>
                    <ChevronDownIcon className="size-4 flex-none text-muted-foreground" />
                  </span>
                )}
                <ComputerSubline place={place} compact={floats} />
              </span>
            ) : undefined
          }
          field={
            renaming && (
              <TitleField
                session={session}
                className="field-sizing-content -mx-1 w-auto max-w-[calc(100%+8px)] min-w-12 bg-muted! px-1"
                onDone={() => setRenaming(false)}
              />
            )
          }
        >
          {/* Where nothing is open its page has the agents, and on a phone always. */}
          {hasNoChat && !(hasOnlyTabs && (phone || tabs === 0)) && <AddChat session={session} small={phone} />}
          {/* What it has is behind the title there. */}
          {!phone && (
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    variant="ghost"
                    size="icon"
                    className="hover:bg-transparent aria-expanded:bg-transparent dark:hover:bg-transparent"
                    aria-label="More"
                  />
                }
              >
                <EllipsisIcon />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <SessionMenuItems session={session} onRename={() => setRenaming(true)} />
              </DropdownMenuContent>
            </DropdownMenu>
          )}
          {(!hasOnlyTabs || (phone && tabs > 0)) && <BenchToggle sessionId={sessionId} />}
        </TitleBar>
      </div>
      {hasOnlyTabs ? (
        phone && <EmptySession session={session} />
      ) : hasNoChat ? (
        <SessionTerminal session={session} />
      ) : (
        <AppsContext value={drawApp}>
          <SessionRoom
            session={session}
            modelInside={floats}
            other={choice && { name: choice.agent.name, isBusy: choice.isBusy, onChange: () => changeAgent(session) }}
          />
        </AppsContext>
      )}
    </div>
  )
}
