import { CheckIcon, SquareTerminalIcon, XIcon } from "lucide-react"
import { Button, Spinner, Sticker, CommandWords } from "@veynode/ui"
import type { ReactNode } from "react"

import type { ChatTakeover, TakeoverState } from "../model"
import { AskHead } from "./AskHead"
import { type MoreWay, MoreWays } from "./MoreWays"

/**
 * What the person does with a request for help. `done`: they did it on the screen before them. Elsewhere they give it
 * back where they work (TakeoverBar). `skip`: the agent goes on without it. `decline`: it is not to be done at all.
 */
export type TakeoverAction = "take" | "run" | "done" | "later" | "skip" | "decline"

export type TakeoverCardProps = {
  takeover: ChatTakeover
  /** In the place of its sticker. */
  icon?: ReactNode
  /** What the place shows now, or why that is not known. It fills its frame, and a press on it leads there too. */
  picture?: ReactNode
  /** It can be put off. */
  postpones?: boolean | undefined
  /** It can be refused, and not only skipped. */
  refuses?: boolean | undefined
  /** It is done on another page, which the person can go to. Otherwise it is on the screen in front of them. */
  away?: boolean | undefined
  onAction?: ((action: TakeoverAction) => void) | undefined
}

const labels: Record<Exclude<TakeoverState, "waiting">, string> = {
  later: "Postponed",
  active: "You are on it",
  running: "Running",
  checking: "Checking",
  done: "Done",
  ended: "Ended",
  failed: "Did not work",
  skipped: "Skipped",
  declined: "Declined",
}

/** What the person goes to, by its sticker. */
const PLACES: Partial<Record<ChatTakeover["sticker"], string>> = { terminal: "terminal", globe: "page" }

function StateSign({ state }: { state: TakeoverState }) {
  if (state === "waiting") return <span data-state-dot="waiting" className="flex-none" />
  if (state === "later") return <span data-state-dot="idle" className="flex-none" />
  if (state === "active") return <span data-state-dot="done" className="flex-none" />
  if (state === "checking" || state === "running") return <Spinner className="mx-px size-3 flex-none" />
  if (state === "done") return <CheckIcon aria-hidden className="size-3.5 flex-none" />
  return state === "ended" ? null : <XIcon aria-hidden className="size-3.5 flex-none" />
}

/**
 * The agent is stuck on something only the person can do (a login, a code, a system prompt). It says what to do, on
 * what, and whose turn it is on which computer, with the way there beside that. While they are at it they can say here
 * too that it is done, and not only where they work. Its `picture` goes with the answer. Why, when that is enough, and
 * how else to answer it are behind the three dots, with the whole of a long title. So it is as high in every state, but
 * for the picture. Controlled: the state lives in the model.
 */
export function TakeoverCard({
  takeover,
  icon,
  picture,
  postpones = true,
  refuses = true,
  away = true,
  onAction,
}: TakeoverCardProps) {
  const { task, state, command, place, site, action, reason, until, waited, note } = takeover
  const isAtIt = state === "active" || state === "running"
  const isOpen = state === "waiting" || state === "later" || isAtIt
  const there = PLACES[takeover.sticker] ?? "screen"
  const isPictured = isOpen && picture !== undefined
  const act = (action: TakeoverAction) => () => onAction?.(action)
  const more: MoreWay[] = []
  // What runs already is ended where it runs.
  if (isOpen && state !== "running") {
    // Such as a sign-in they agreed to on their phone. What has a button of its own is not done elsewhere.
    if (!isAtIt && away && command === undefined && action === undefined)
      more.push({ name: "Done", detail: "You did it without going there", onChoose: act("done") })
    if (state === "waiting" && postpones) more.push({ name: "Later", onChoose: act("later") })
    more.push({ name: "Skip", detail: "The agent goes on without it", onChoose: act("skip") })
    if (refuses)
      more.push({
        name: "Decline",
        detail: "The agent drops it and tries no other way",
        onChoose: act("decline"),
      })
  }
  const where = [site, place].filter(Boolean).join(" · ")
  // What is ended where it runs, or seen by the node itself, needs no word of theirs.
  const canSayDone = state === "active" && command === undefined && action === undefined
  const why = [
    reason,
    until && `Done when: ${until}`,
    where && `Where: ${where}`,
    state === "waiting" && waited,
    note && `You said: ${note}`,
  ].filter((words) => typeof words === "string" && words !== "")
  return (
    <section data-slot="takeover" data-state={state} data-pictured={isPictured || undefined} aria-label={task}>
      {isPictured && (
        // The button under it does the same and has a name, so the keyboard and a screen reader meet only that.
        <button
          type="button"
          data-slot="takeover-picture"
          aria-hidden
          tabIndex={-1}
          // A press would give it the focus all the same.
          onMouseDown={(event) => event.preventDefault()}
          onClick={act("take")}
        >
          {picture}
        </button>
      )}
      <AskHead
        icon={isPictured ? null : (icon ?? <Sticker kind={takeover.sticker} size={40} />)}
        title={task}
        line={site ?? reason}
        first="title"
        state={
          <>
            <StateSign state={state} />
            <span className="truncate">
              {state === "waiting" ? (place ? `Your turn on ${place}` : "Your turn") : labels[state]}
            </span>
          </>
        }
        ways={
          <>
            <MoreWays
              title={task}
              why={why.length > 0 && why.map((words, i) => <p key={i}>{words}</p>)}
              ways={more}
              button={<Button variant="ghost" size="icon-sm" className="text-muted-foreground" />}
            />
            {isAtIt ? (
              <>
                <Button size="sm" variant="outline" aria-label={`Back to the ${there}`} onClick={act("take")}>
                  Back
                </Button>
                {canSayDone && (
                  <Button size="sm" onClick={act("done")}>
                    Done
                  </Button>
                )}
              </>
            ) : (
              isOpen &&
              (command !== undefined ? (
                <Button size="sm" onClick={act("run")}>
                  Run
                </Button>
              ) : action !== undefined ? (
                <Button size="sm" onClick={act("take")}>
                  {action}
                </Button>
              ) : away ? (
                <Button size="sm" aria-label={`Open the ${there}`} onClick={act("take")}>
                  Open
                </Button>
              ) : (
                <Button size="sm" onClick={act("done")}>
                  Done
                </Button>
              ))
            )}
          </>
        }
      >
        {command !== undefined && (
          <div data-slot="takeover-command">
            <code aria-label="Command">
              <CommandWords command={command} />
            </code>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Open the terminal"
              title="Open the terminal"
              onClick={act("take")}
            >
              <SquareTerminalIcon />
            </Button>
          </div>
        )}
      </AskHead>
    </section>
  )
}
