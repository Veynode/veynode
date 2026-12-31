import { Button, Sticker } from "@veynode/ui"
import { type ReactNode, useEffect, useState } from "react"

import { spent, useSeconds } from "../parts/Elapsed"
import { StateMark } from "../parts/StateMark"
import { saidOf, type Task } from "./background"

export type TaskActions = {
  /** Undefined: nobody can now. */
  onStop?: ((taskId: string) => Promise<void>) | undefined
  /** One that failed is on the screen, and the node does not know that the person saw it. Keep it the same function. */
  onSee?: (() => void) | undefined
}

/** Something the agent does beside the conversation, or did: what it is, and how it stands. All of them are as high. */
export function TaskRow({
  task,
  agentIcon,
  onStop: stopTask,
  onSee,
  onOpen,
}: TaskActions & {
  task: Task
  /** The mark of the agent, for those that are agents themselves. */
  agentIcon: ReactNode
  /** Goes to what there is of it in the chat. */
  onOpen?: (() => void) | undefined
}) {
  const { id, kind, workflow, canStop, how, seen, chat } = task
  const onStop = chat ? chat.onStop : stopTask && (() => stopTask(id))
  const { title, state, line, since } = saidOf(task)
  const seconds = useSeconds(since)
  const [stopping, setStopping] = useState(false)
  const isNews = how === "failed" && !seen
  useEffect(() => {
    if (isNews) onSee?.()
  }, [isNews, onSee])
  return (
    <div data-slot="task-row" data-state={state} title={title}>
      <span data-slot="task-icon">
        {chat ? (
          chat.icon
        ) : kind === "agent" ? (
          agentIcon
        ) : (
          <Sticker
            kind={workflow ? "workflow" : kind === "command" ? "terminal" : kind === "server" ? "globe" : "gear"}
            size={24}
            flat={false}
          />
        )}
      </span>
      <div>
        <p>
          {onOpen ? (
            <button type="button" onClick={onOpen}>
              {title}
            </button>
          ) : (
            title
          )}
        </p>
        <p>{[...line, ...(seconds === undefined ? [] : [spent(seconds)])].join(" · ")}</p>
      </div>
      {state === "running" && canStop && onStop ? (
        <Button
          variant="ghost"
          size="sm"
          disabled={stopping}
          onClick={() => {
            setStopping(true)
            void onStop().finally(() => setStopping(false))
          }}
        >
          Stop
        </Button>
      ) : (
        // That it runs is said by its line, which counts the time: nothing turns for it.
        state !== "running" && <StateMark state={state} />
      )}
    </div>
  )
}
