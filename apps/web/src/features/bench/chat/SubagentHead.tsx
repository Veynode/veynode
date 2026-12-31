import { spent, useSeconds } from "@veynode/chat"
import type { SubagentTalk } from "@veynode/protocol"
import { Button, Spinner } from "@veynode/ui"
import { SearchIcon } from "lucide-react"
import { useState } from "react"

const WORDS = { running: "Running", completed: "Done", failed: "Failed", stopped: "Stopped" }
const amount = new Intl.NumberFormat("en-US", { notation: "compact", maximumSignificantDigits: 3 })
const counted = (n: number, what: string) => `${n} ${what}${n === 1 ? "" : "s"}`

/**
 * How it stands, over its talk. It is as high however it goes. An agent that tells nothing of its model or what it
 * used, as Codex, has one line, in the middle.
 * `news`: what is said of the connection, or why the last question for more failed.
 */
export function SubagentHead({
  talk,
  news,
  onStop,
  onFind,
}: {
  talk: SubagentTalk
  news: string | undefined
  /** Without it, it cannot be stopped from here. */
  onStop: ((taskId: string) => Promise<void>) | undefined
  onFind: () => void
}) {
  const { state, startedAt, endedAt, type, model, used, task } = talk
  const runs = state === "running"
  const seconds = useSeconds(runs && !news ? startedAt : undefined)
  const took =
    !runs && startedAt !== undefined && endedAt !== undefined
      ? spent(Math.round((endedAt - startedAt) / 1000))
      : undefined
  const time = seconds === undefined ? took : spent(seconds)
  // Where it does not fit, as on a phone, the end is cut off.
  const facts = [
    model,
    type,
    used && `${amount.format(used.tokens)} tokens`,
    used && counted(used.tools, "tool call"),
  ].filter(Boolean)
  const [stopping, setStopping] = useState(false)
  return (
    <header className="flex h-14 flex-none items-center gap-3 border-b px-4">
      <div className="min-w-0 flex-1 text-sm leading-5 tabular-nums">
        <p className="flex items-center gap-1.5">
          {runs && !news && <Spinner className="size-3.5 flex-none" />}
          <span className={state === "failed" ? "text-destructive" : "font-medium"}>{WORDS[state]}</span>
          <span className="truncate text-muted-foreground">{[time, news].filter(Boolean).join(" · ")}</span>
        </p>
        {facts.length > 0 && (
          <p className="truncate text-muted-foreground" title={facts.join(" · ")}>
            {facts.join(" · ")}
          </p>
        )}
      </div>
      <Button variant="ghost" size="icon-sm" aria-label="Find" title="Find" onClick={onFind}>
        <SearchIcon />
      </Button>
      {task !== undefined && runs && onStop && (
        <Button
          variant="outline"
          size="sm"
          disabled={stopping}
          onClick={() => {
            setStopping(true)
            void onStop(task).finally(() => setStopping(false))
          }}
        >
          Stop
        </Button>
      )}
    </header>
  )
}
