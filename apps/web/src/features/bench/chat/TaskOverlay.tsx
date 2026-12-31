import { useQuery } from "@tanstack/react-query"
import { type DetailOf, TaskDetailView } from "@veynode/chat"
import type { OverlayComponent } from "@veynode/navigation/react"
import { Button, DialogFooter, DialogHeader, DialogTitle } from "@veynode/ui"
import { useState } from "react"

import { nodes, useAnySession } from "../../../data/node"
import { useOfSession, useSession } from "../../../data/use-session"
import { sessionPages, useAppNavigator } from "../../../navigation"
import { tell } from "../../../shell/tell"
import { taskDetailQuery } from "../queries"
import { useOpenSubagent } from "../use-tasks"

/**
 * All of a task, or of an agent of a workflow. The overlay is about `<chat>:<agent>:<id>`: the id of the task, or with
 * the number of an agent that of the call that started its workflow.
 */
export const TaskOverlay: OverlayComponent = ({ overlay: { param = "" }, close }) => {
  const [chat = "", number = "", ...rest] = param.split(":")
  const agent = number === "" ? undefined : Number(number)
  const id = rest.join(":")
  const now = useFound(chat, id, agent)
  // It goes from the list with the person's next prompt. Who reads it goes on.
  const [last, setLast] = useState(now)
  // `now` itself is another object at each draw.
  if (now && !(last && isSame(now, last))) setLast(now)
  const of = now ?? last
  if (!of)
    return (
      <DialogHeader>
        <DialogTitle>This is not there any more</DialogTitle>
      </DialogHeader>
    )
  return <Detail chat={chat} id={id} agent={agent} of={of} close={close} />
}

const isSame = (a: DetailOf, b: DetailOf) =>
  "task" in a ? "task" in b && a.task === b.task : "agent" in b && a.agent === b.agent && a.phase === b.phase

type DetailProps = { chat: string; id: string; agent: number | undefined; of: DetailOf; close: () => void }

function Detail({ chat, id, agent, of, close }: DetailProps) {
  const runs = "task" in of ? of.task.how === undefined : of.agent.state === "running"
  const { data } = useQuery(taskDetailQuery(chat, id, agent, runs))
  return (
    <>
      <TaskDetailView of={of} detail={data} />
      <ToTab chat={chat} id={id} agent={agent} of={of} close={close} call={data?.call} isAsking={data === undefined} />
    </>
  )
}

/** Leads to the tab of an agent. `call`: what started an agent task, which only the computer says. */
function ToTab({
  chat,
  id,
  agent,
  of,
  close,
  call,
  isAsking,
}: DetailProps & { call?: string | undefined; isAsking: boolean }) {
  const open = useOpenSubagent(chat)
  const beside = useAnySession(chat)?.parentSessionId
  const host = beside ?? chat
  const navigator = useAppNavigator()
  const isAgent = "agent" in of || of.task.kind === "agent"
  const by = agent === undefined ? call : id
  // There from the beginning, so that the dialog stays as high.
  if (!open || !isAgent || (by === undefined && !isAsking)) return null
  const title = "agent" in of ? of.agent.label : of.task.title
  const go = () => {
    close()
    if (navigator.getState().stack.some(({ params }) => params.sessionId === host)) return open(by!, title, agent)
    // From a page that is not the chat's, such as that of what runs.
    nodes
      .of(chat)
      .node.request("bench/open", { sessionId: host, kind: "subagent", call: by!, agent, title, chat: beside && chat })
      .then((tab) => navigator.to(sessionPages.bench, { sessionId: host }, { search: { tab } }), tell)
  }
  return (
    <DialogFooter>
      <Button variant="outline" disabled={by === undefined} onClick={go}>
        Open in a tab
      </Button>
    </DialogFooter>
  )
}

function useFound(chat: string, id: string, agent: number | undefined): DetailOf | undefined {
  const running = useOfSession(chat, ({ state }) => state.tasks)
  const ended = useOfSession(chat, ({ state }) => state.endedTasks)
  const { timeline } = useSession(chat)
  const tasks = [...(running ?? []), ...(ended ?? [])]
  if (agent === undefined) {
    const task = tasks.find((one) => one.id === id)
    return task && { task }
  }
  // While it runs its task says how it goes, afterwards the log.
  const logged = timeline.items.find((item) => item.id === id)
  const workflow =
    tasks.find((one) => one.workflow?.toolCallId === id)?.workflow ??
    (logged && "workflow" in logged ? logged.workflow : undefined)
  const found = workflow?.agents.find((one) => one.id === agent)
  return found && { agent: found, phase: workflow!.phases.find((phase) => phase.id === found.phase)?.title }
}
