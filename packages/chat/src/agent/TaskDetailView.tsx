import type { BackgroundTask, EndedTask, TaskDetail, WorkflowAgent } from "@veynode/protocol"
import { DialogHeader, DialogScroll, DialogTitle } from "@veynode/ui"
import { useLayoutEffect, useRef } from "react"

import { spent, useSeconds } from "../parts/Elapsed"
import { amount } from "./workflow"

/** A task, or one agent of a workflow with the name of its phase. */
export type DetailOf =
  | { task: BackgroundTask & Partial<EndedTask> }
  | { agent: WorkflowAgent; phase: string | undefined }

const KINDS = { command: "Command", agent: "Agent", server: "Server", other: "Task" }
const AGENT_STATES = { waiting: "Waiting", running: "Running", done: "Done", failed: "Failed" }
const ENDS = { completed: "Done", failed: "Failed", stopped: "Stopped" }

/**
 * All that is known of one thing the agent does beside the conversation, in a dialog that is as high from the beginning.
 * `detail`: what is only asked for here, once it has come.
 */
export function TaskDetailView({ of, detail = {} }: { of: DetailOf; detail?: TaskDetail | undefined }) {
  const task = "task" in of ? of.task : undefined
  const agent = "agent" in of ? of.agent : undefined
  const isCommand = task?.kind === "command"
  const used = task?.used ?? (agent?.tokens === undefined ? undefined : { tokens: agent.tokens, tools: agent.tools })
  const now = detail.now ?? agent?.says
  const phase = "phase" in of ? of.phase : undefined
  const isRunning = task ? task.how === undefined : agent?.state === "running"
  const facts: [name: string, value: string | undefined][] = isCommand
    ? []
    : [
        agent ? ["Model", detail.model] : ["Type", detail.type],
        ["Tokens", used && amount.format(used.tokens)],
        ["Tool calls", used?.tools?.toString()],
        [isRunning ? "Now" : "Last tool", now],
      ]
  return (
    <>
      <DialogHeader>
        <DialogTitle>
          <span className="line-clamp-1">{agent ? agent.label : KINDS[task!.kind]}</span>
        </DialogTitle>
        <div data-slot="steps-state" className="text-sm text-muted-foreground tabular-nums">
          <How of={of} />
        </div>
      </DialogHeader>
      <DialogScroll>
        <div data-slot="steps" data-alone="" data-tall="">
          <p data-slot="steps-subject">
            {task ? task.title : [phase, AGENT_STATES[agent!.state]].filter(Boolean).join(" · ")}
          </p>
          {facts.length > 0 && (
            <dl data-slot="task-facts">
              {facts.map(([name, value]) => (
                <div key={name}>
                  <dt>{name}</dt>
                  <dd title={value}>{value ?? "—"}</dd>
                </div>
              ))}
            </dl>
          )}
          {detail.command !== undefined && <Block name="Command" text={detail.command} mono />}
          {isCommand && detail.output !== undefined && <Output text={detail.output} />}
          {detail.asked !== undefined && <Block name="Asked" text={detail.asked} />}
          {detail.answer !== undefined && !isRunning && <Block name="Answer" text={detail.answer} />}
        </div>
      </DialogScroll>
    </>
  )
}

/** How long it goes on, or how it went. */
function How({ of }: { of: DetailOf }) {
  const task = "task" in of ? of.task : undefined
  const seconds = useSeconds(task && task.how === undefined ? task.startedAt : undefined)
  if (!task) {
    const { took, state } = (of as Extract<DetailOf, { agent: unknown }>).agent
    return state === "running" || took === undefined ? null : spent(Math.round(took / 1000))
  }
  const { how, startedAt, endedAt } = task
  if (!how) return seconds === undefined ? null : spent(seconds)
  const took =
    startedAt === undefined || endedAt === undefined ? undefined : spent(Math.round((endedAt - startedAt) / 1000))
  return [ENDS[how], took].filter(Boolean).join(" · ")
}

function Block({ name, text, mono }: { name: string; text: string; mono?: boolean }) {
  return (
    <section data-slot="task-block">
      <h3>{name}</h3>
      <p data-mono={mono ? "" : undefined}>{text}</p>
    </section>
  )
}

/** The last lines of a command, in a box of its own height: who is at its end stays there. */
function Output({ text }: { text: string }) {
  const box = useRef<HTMLPreElement>(null)
  const isAtEnd = useRef(true)
  useLayoutEffect(() => {
    if (isAtEnd.current && box.current) box.current.scrollTop = box.current.scrollHeight
  }, [text])
  return (
    <section data-slot="task-block">
      <h3>Output</h3>
      <pre
        ref={box}
        data-slot="task-output"
        onScroll={({ currentTarget: at }) => (isAtEnd.current = at.scrollHeight - at.scrollTop - at.clientHeight < 2)}
      >
        {text}
      </pre>
    </section>
  )
}
