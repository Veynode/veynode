import { useQuery, useQueryClient } from "@tanstack/react-query"
import { ChatRoom, SubagentContext, TaskDetailContext, wordsThatShine } from "@veynode/chat"
import type { ToolItem } from "@veynode/chat/log"
import { usePage, usePageCovered } from "@veynode/navigation/react"
import { type BenchTab, type Session, SUBAGENT_TABS_SINCE } from "@veynode/protocol"
import { useCallback, useEffect, useRef, useState } from "react"

import { useAnySession, usePlace } from "../../../data/node"
import { useOfSession, useSessionAtRest } from "../../../data/use-session"
import { useFinder } from "../../../shell/finders"
import { NotConnected } from "../../../shell/NotConnected"
import { Empty } from "../../../shell/Page"
import { newsOf } from "../../../shell/reach"
import { subagentCallQuery, subagentQuery } from "../queries"
import { useOpenFile } from "../use-open-file"
import { useOpenSubagent, useTaskActions } from "../use-tasks"
import { AppLooks } from "./AppLooks"
import { useOpenPicture } from "./PictureOverlay"
import { SubagentFind } from "./SubagentFind"
import { SubagentHead } from "./SubagentHead"
import { drawn, grow, type Kept, withAsks } from "./subagent-talk"
import { Talk } from "./Talk"
import { TalkSkeleton } from "./TalkSkeleton"
import { picturesInTabs } from "./tab-pictures"
import { useRowParts } from "./use-row-parts"

type Tab = Extract<BenchTab, { kind: "subagent" }>

/**
 * What one subagent does, to be followed beside the chat: what it was asked and its talk, as the chat shows one. The
 * call it is of may be in another chat of the session (`tab.chat`).
 */
export function SubagentTab({ session, tab }: { session: Session; tab: Tab }) {
  const beside = useAnySession(tab.chat ?? session.id)
  if (tab.chat !== undefined && !beside) return <Empty title="Its chat was removed" sticker="newChat" state="gone" />
  return <OfChat session={beside ?? session} tab={tab} />
}

/** Over for a while, and then its agent has it go on: the tasks of the chat are what tells of that. */
function useGoesOn(sessionId: string, queryKey: readonly unknown[]) {
  const queries = useQueryClient()
  const tasks = useOfSession(sessionId, ({ state }) => {
    const running = (state.tasks ?? []).filter(({ kind }) => kind === "agent").map(({ id }) => id)
    return `${running.join()}|${(state.endedTasks ?? []).map(({ id, endedAt }) => `${id} ${endedAt}`).join()}`
  })
  const key = JSON.stringify(queryKey)
  useEffect(() => {
    void queries.invalidateQueries({ queryKey: JSON.parse(key) as unknown[], exact: true }, { cancelRefetch: false })
  }, [queries, key, tasks])
}

function OfChat({ session, tab }: { session: Session; tab: Tab }) {
  const { id: sessionId } = session
  const place = usePlace(sessionId)
  const { view } = place
  const { active } = usePage()
  const online = view.status === "online"
  const isKnown = online && view.protocol >= SUBAGENT_TABS_SINCE
  const query = subagentQuery(sessionId, tab.call, tab.agent)
  const { data, error } = useQuery({ ...query, subscribed: active, enabled: isKnown })
  useGoesOn(sessionId, query.queryKey)
  if (data) return <Talking session={session} tab={tab} kept={data} error={error?.message} />
  if (!online) return <NotConnected place={place} />
  if (!isKnown)
    return <Empty title={`Update Veynode on ${place.name} to follow its subagents here`} sticker="monitor" />
  if (error) return <Empty title="It could not be read" detail={error.message} state="failed" />
  return <TalkSkeleton />
}

type TalkingProps = { session: Session; tab: Tab; kept: Kept; error: string | undefined }

function Talking({ session, tab, kept, error }: TalkingProps) {
  const { id: sessionId } = session
  const { call, agent } = tab
  const place = usePlace(sessionId)
  const { node, view } = place
  const { active } = usePage()
  const queries = useQueryClient()
  const parts = useRowParts(session)
  const openFile = useOpenFile(session, session.parentSessionId)
  const openSubagent = useOpenSubagent(sessionId)
  const { onStop } = useTaskActions(sessionId)
  const state = useOfSession(sessionId, (view) => view.state)
  const { timeline: log } = useSessionAtRest(sessionId, usePageCovered())

  const timeline = withAsks(drawn(kept), log, agent === undefined ? call : undefined)
  const openPicture = useOpenPicture(sessionId)

  // The part before, as the person comes near the beginning. One at a time.
  const reading = useRef(false)
  const readEarlier = useCallback(async () => {
    const { queryKey } = subagentQuery(sessionId, call, agent)
    const before = queries.getQueryData<Kept>(queryKey)?.talk.earlier
    if (before === undefined || reading.current) return
    reading.current = true
    try {
      const came = await node.request("session/subagent", { sessionId, call, agent, before })
      queries.setQueryData<Kept>(queryKey, (had) => grow(had, came, "before"))
    } catch {
      // It is asked for again as the person scrolls on.
    } finally {
      reading.current = false
    }
  }, [queries, node, sessionId, call, agent])

  const box = useRef<HTMLDivElement>(null)
  /** Another number for each time the bar is asked for. */
  const [finding, setFinding] = useState<number>()
  const find = () => setFinding((asked) => (asked ?? 0) + 1)
  useFinder(box, active, false, find)
  const [shows, setShows] = useState<{ id: string }>()
  const lookEarlier = useCallback(() => void readEarlier(), [readEarlier])

  const readWhole = (item: ToolItem) => queries.fetchQuery(subagentCallQuery(sessionId, call, agent, item))
  const onPicture = (id: string) => {
    picturesInTabs.set(sessionId, timeline)
    openPicture(`${id}:tab`)
  }
  // Of a workflow that a subagent runs, its agents have their own tabs.
  const openAgent =
    openSubagent &&
    ((id: string, number?: number) => {
      const item = timeline.items.find((one) => one.id === id)
      const workflow = item?.kind === "tool" ? item.workflow : undefined
      const label = workflow?.agents.find((one) => one.id === number)?.label
      openSubagent(id, label ?? (item?.kind === "tool" ? item.title : "Agent"), number)
    })
  const news = view.status === "online" ? error : (newsOf(place) ?? "Not connected")

  return (
    // The shortcut is for where the keys are.
    <div ref={box} tabIndex={-1} className="flex min-h-0 flex-1 flex-col outline-none">
      <SubagentHead talk={kept.talk} news={news} onStop={onStop} onFind={find} />
      {finding !== undefined && (
        <SubagentFind
          box={box}
          timeline={timeline}
          onEarlier={lookEarlier}
          onShow={setShows}
          onClose={() => setFinding(undefined)}
          asked={finding}
        />
      )}
      {timeline.items.length === 0 ? (
        <Empty title={kept.talk.state === "running" ? "Nothing from it yet" : "It left nothing to show"} />
      ) : (
        <AppLooks sessionId={sessionId}>
          <SubagentContext value={openSubagent}>
            <TaskDetailContext value={openAgent}>
              <ChatRoom composer={null}>
                <Talk
                  {...parts}
                  readWhole={readWhole}
                  onPicture={onPicture}
                  timeline={timeline}
                  readable
                  tasks={view.status === "online" ? state.tasks : undefined}
                  onStopTask={onStop}
                  shining={wordsThatShine(state.config)}
                  onEarlier={() => void readEarlier()}
                  earlierComes={view.status === "online"}
                  onFile={openFile}
                  shows={shows}
                />
              </ChatRoom>
            </TaskDetailContext>
          </SubagentContext>
        </AppLooks>
      )}
    </div>
  )
}
