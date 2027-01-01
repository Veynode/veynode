import { Button } from "@veynode/ui"
import { type CSSProperties, use, useState } from "react"

import { CardLine } from "../parts/CardLine"
import { spent, useSeconds } from "../parts/Elapsed"
import { useKept } from "../parts/kept"
import { StateMark } from "../parts/StateMark"
import { TalkCard } from "../parts/TalkCard"
import type { WorkflowItem } from "./timeline"
import { useSomeAgents } from "./use-some-agents"
import { type Phase, TaskDetailContext, TasksContext, useStanding } from "./workflow"

/**
 * How a workflow goes, in the place of the call that started it: a row for each phase, with a piece of its strip for each
 * agent. It is as high at its end as it was at its beginning.
 */
export function WorkflowCard({
  item,
  onSteps,
}: {
  item: WorkflowItem
  /** Its agents are not shown in the card but where this leads, by the id of the call. */
  onSteps?: ((line: string) => void) | undefined
}) {
  const [chosen, setOpen] = useKept(`${item.id} open`, false)
  const open = chosen && !onSteps
  const [stopping, setStopping] = useState(false)
  const { status, phases, failed, line, since, task } = useStanding(item)
  const seconds = useSeconds(since)
  const digits = String(Math.max(...phases.map(({ agents }) => agents.length))).length
  const stop = use(TasksContext)?.onStop
  const openAgent = use(TaskDetailContext)
  return (
    <TalkCard
      sticker="workflow"
      failed={failed > 0 || status === "failed"}
      oneLine
      title={item.workflow.title}
      detail={[...line, ...(seconds === undefined ? [] : [spent(seconds)])].join(" · ")}
    >
      <div data-slot="workflow-phases" style={{ "--digits": digits } as CSSProperties}>
        {phases.map((phase) => (
          <div key={phase.id}>
            <div data-slot="workflow-phase" data-state={phase.state}>
              <StateMark state={phase.state} />
              <span data-part="title">{phase.title}</span>
              <span data-slot="workflow-strip" aria-hidden>
                {phase.pieces.map(({ state, size }, i) => (
                  <i key={i} data-plays="" data-state={state} style={size > 1 ? { flexGrow: size } : undefined} />
                ))}
              </span>
              <span>{phase.agents.length > 0 && `${phase.done} of ${phase.agents.length}`}</span>
            </div>
            {open && (
              <Agents
                id={`${item.id} ${phase.id}`}
                phase={phase}
                onOpen={openAgent && ((agent) => openAgent(item.id, agent))}
              />
            )}
          </div>
        ))}
      </div>
      <CardLine
        ways={
          task?.canStop &&
          status === "running" &&
          stop && (
            <Button
              size="sm"
              variant="outline"
              disabled={stopping}
              onClick={() => {
                setStopping(true)
                void stop(task.id).finally(() => setStopping(false))
              }}
            >
              Stop
            </Button>
          )
        }
      >
        <Button
          data-at-start=""
          size="sm"
          variant="ghost"
          {...(onSteps
            ? { "aria-haspopup": "dialog", onClick: () => onSteps(item.id) }
            : { "aria-expanded": open, onClick: () => setOpen(!open) })}
        >
          {open ? "Hide agents" : "Show agents"}
        </Button>
      </CardLine>
    </TalkCard>
  )
}

type AgentsProps = { id: string; phase: Phase; onOpen: ((agent: number) => void) | undefined }

function Agents({ id, phase: { agents }, onOpen }: AgentsProps) {
  const { shown, more } = useSomeAgents(id, agents)
  const Row = onOpen ? "button" : "div"
  return (
    <div data-slot="workflow-agents">
      {shown.map(({ id, label, state, says, took }) => (
        <Row key={id} data-slot="workflow-agent" {...(onOpen && { type: "button", onClick: () => onOpen(id) })}>
          <StateMark state={state} />
          <span>{label}</span>
          <span data-part="says">{says}</span>
          <span>{took !== undefined && state !== "running" && spent(Math.round(took / 1000))}</span>
        </Row>
      ))}
      {more}
    </div>
  )
}
