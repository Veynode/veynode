import { AppsContext } from "@veynode/chat"
import { type ChatApp } from "@veynode/chat/log"
import { useMode, usePage, useStackState } from "@veynode/navigation/react"
import { Button, DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@veynode/ui"
import { EllipsisIcon } from "lucide-react"
import { useCallback, useEffect, useState } from "react"

import { useAnySession, usePlace } from "../../data/node"
import { isBench, useAppNavigator } from "../../navigation"
import { TitleBar } from "../../shell/Page"
import { useTallTop } from "../../shell/use-tall-top"
import { BenchToggle } from "../bench/BenchToggle"
import { SessionApp } from "../bench/chat/SessionApp"
import { SessionRoom } from "../bench/chat/SessionRoom"
import { useLinks } from "../bench/links"
import { SessionTerminal } from "../bench/terminal/SessionTerminal"
import { SessionIcon } from "./SessionIcon"
import { NoChat } from "../../shell/NotConnected"
import { SessionMenuItems, useSessionActions } from "./SessionActions"
import { useKeepBench } from "./session-link"
import { TitleField } from "./TitleField"
import { useAgentChoice } from "./use-agent-choice"

/**
 * An agent's session: the talk, what it does, and what it asks. An agent is a tool: the title is the work, not a name.
 * Without an agent it is a terminal.
 */
export function SessionPage() {
  const { entry, active, backTo, goBack } = usePage()
  const benchOpen = useStackState().stack.some(isBench)
  useKeepBench(active ? benchOpen : undefined)
  const sessionId = entry.params.sessionId ?? ""
  const { node } = usePlace(sessionId)
  const { changeAgent } = useSessionActions()
  const navigator = useAppNavigator()
  const phone = useMode() === "stack"
  const top = useTallTop()
  const [renaming, setRenaming] = useState(false)
  const session = useAnySession(sessionId)
  const choice = useAgentChoice(session)
  const onLink = useLinks(sessionId)
  const drawApp = useCallback((app: ChatApp) => <SessionApp sessionId={sessionId} app={app} />, [sessionId])

  useEffect(() => {
    if (active) node.looked(sessionId)
  }, [active, node, sessionId])

  if (!session)
    return (
      <div className="flex h-full min-w-0 flex-1 flex-col bg-background">
        <TitleBar title={entry.title} onBack={backTo && goBack} />
        <NoChat main />
      </div>
    )

  const isTerminal = session.agent === undefined
  // On a phone whose screen goes on behind an island and the home indicator, whole bars would take much of it: the title,
  // its buttons and the composer float over the talk, and nothing is under the composer.
  const floats = phone && !isTerminal && top.isTall
  return (
    <div
      className="flex h-full min-h-0 min-w-0 flex-1 flex-col bg-background [--title-inset:calc(var(--title-bar)+var(--stack-inset-top,0px))]"
      data-settings={floats ? "title" : undefined}
      onClick={onLink}
    >
      {/* Over a talk it has no room of its own: that goes on under it. */}
      <div className={isTerminal ? "flex-none" : "absolute inset-x-0 top-0 z-10"}>
        <TitleBar
          ref={top.ref}
          wide={isTerminal}
          over={!isTerminal}
          title={session.title}
          icon={<SessionIcon session={session} size={floats ? 20 : 16} />}
          floats={floats}
          onBack={backTo && goBack}
          onTitle={() => (phone ? navigator.openOverlay("chat", { param: sessionId }) : setRenaming(true))}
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
          {/* What it has is behind the title there. */}
          {!phone && (
            <DropdownMenu>
              <DropdownMenuTrigger render={<Button variant="ghost" size="icon" aria-label="More" />}>
                <EllipsisIcon />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <SessionMenuItems session={session} onRename={() => setRenaming(true)} />
              </DropdownMenuContent>
            </DropdownMenu>
          )}
          <BenchToggle sessionId={sessionId} />
        </TitleBar>
      </div>
      {isTerminal ? (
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
