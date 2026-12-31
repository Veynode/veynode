import type { EndedTask, Goal, Wake } from "@veynode/protocol"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogScroll,
  DialogTitle,
  Popover,
  PopoverContent,
  useIsMobile,
} from "@veynode/ui"
import { ClockIcon, TargetIcon } from "lucide-react"
import { type MouseEvent, type ReactNode, use, useEffect, useMemo, useRef, useState } from "react"

import { StateMark } from "../parts/StateMark"
import { countOf, type Task, tasksOf, wordsOf } from "./background"
import { goalInWords, GoalRow, type OnGoal, wakeInWords, WakeRow } from "./NextRows"
import { type TaskActions, TaskRow } from "./TaskRow"
import { TaskDetailContext } from "./workflow"

/** That all of it is done is said for so long. */
const DONE_MS = 2500
/** A line that is there so long after a prompt belongs to the new turn, too. */
const CARRIED_MS = 1000
const TITLE = "Background tasks"

/** A page, an App or a computer that the agent uses now. */
export type Using = {
  id: string
  /** 18px. */
  icon: ReactNode
  name: string
  /** What the line says when it has it for itself, in place of "Using" and the name. */
  words?: string | undefined
  /** Goes there. */
  onShow?: (() => void) | undefined
  onStop?: (() => void) | undefined
}
const NOTHING: Using[] = []
const NEVER: Wake[] = []

/** What the button says. `isShort`: without what can be told from the list. */
type Line = {
  mark: "waiting" | "running" | "failed" | "done" | "goal" | "wake"
  words: string
  isShort: boolean
  alsoFailed: number
}

/**
 * What the agent does in the background, the goal it has, when it goes on by itself, and what it uses now, in one line on
 * the upper edge of the composer: put it right above that. Pressed, it opens the list. It rises and goes down again, and the
 * talk makes room for it once in a turn: after that it stays where it is.
 */
export function BackgroundShelf({
  tasks: running,
  endedTasks,
  works,
  agentIcon,
  onStop,
  onSee,
  onWorkflow,
  goal,
  onGoal,
  wakes = NEVER,
  using = NOTHING,
  instead,
  turn,
}: TaskActions & {
  tasks: Task[] | undefined
  /** What it did there since the person's last prompt. */
  endedTasks: EndedTask[] | undefined
  /** A turn is running. */
  works: boolean
  /** The mark of the agent. */
  agentIcon: ReactNode
  /** Goes to the card of a workflow, by the call that started it. */
  onWorkflow: (toolCallId: string) => void
  goal?: Goal | null | undefined
  onGoal?: OnGoal
  /** When it goes on by itself, the next first. The line says it while the agent rests. */
  wakes?: Wake[] | undefined
  /** After the tasks, or alone in the line. */
  using?: Using[]
  /** What matters more than all of it while it is shown, such as that there is no connection. `isBrief`: soon over. The
      line then lies over the end of the talk, which makes no room for it. */
  instead?: { isShown: boolean; isBrief?: boolean; line: ReactNode }
  /** The prompt that began the turn. With another one the room is given back, as the talk goes up then anyway. */
  turn?: string | undefined
}) {
  const phone = useIsMobile()
  const button = useRef<HTMLButtonElement>(null)
  const openDetail = use(TaskDetailContext)
  const [asked, setOpen] = useState(false)
  const tasks = useMemo(() => tasksOf(running ?? [], endedTasks), [running, endedTasks])
  const hasList = tasks.length > 0 || Boolean(goal) || wakes.length > 0
  const open = asked && hasList && !instead?.isShown
  // It closed as nothing is left in it. The next task is not to open it.
  if (asked && !open) setOpen(false)
  // Those they have looked at are no news any more, but the words stay as they are while the list is open.
  const now = countOf(open ? tasks : tasks.filter(({ seen }) => !seen))
  const isDone = useJustDone(now.running, now.failed === 0 && tasks.some(({ how }) => how === "completed"))
  // An agent that works again when they are over has heard how they ended, and says so itself.
  const areSaid = now.running > 0 || ((now.failed > 0 || isDone) && !works) || (open && tasks.length > 0)
  const next = works ? undefined : wakes[0]
  const isSaid = areSaid || Boolean(goal) || next !== undefined || open
  const line: Line = areSaid
    ? {
        mark: now.waiting > 0 ? "waiting" : now.running > 0 ? "running" : now.failed > 0 ? "failed" : "done",
        words: [wordsOf(now.running, now.failed, now.waiting), ...(goal ? [goalInWords(goal)] : [])].join(" · "),
        isShort: Boolean(goal),
        alsoFailed: now.running > 0 ? now.failed : 0,
      }
    : {
        mark: goal ? "goal" : "wake",
        words: goal ? goalInWords(goal) : (next ?? wakes[0]) ? wakeInWords((next ?? wakes[0])!) : "",
        isShort: false,
        alsoFailed: 0,
      }
  // It keeps its words while it goes down.
  const [said, setSaid] = useState(line)
  if (isSaid && (said.words !== line.words || said.mark !== line.mark || said.alsoFailed !== line.alsoFailed))
    setSaid(line)
  const { mark, words, alsoFailed } = said
  // The line, too, stays in it while it goes down.
  const isInstead = instead?.isShown ?? false
  const [hasLine, setHasLine] = useState(isInstead)
  const isShown = isInstead || isSaid || using.length > 0
  if (hasLine !== isInstead && isShown) setHasLine(isInstead)
  const takesRoom = isInstead && instead?.isBrief ? isSaid || using.length > 0 : isShown
  const keepsRoom = useKeptRoom(takesRoom, turn)
  const hasRoom = takesRoom || keepsRoom
  const [room, setRoom] = useState({ hasRoom, turn, isGivenBack: false })
  if (room.hasRoom !== hasRoom || room.turn !== turn)
    setRoom({ hasRoom, turn, isGivenBack: room.hasRoom && !hasRoom && room.turn !== turn })
  // And so does what else it said.
  const [last, setLast] = useState({ hasTasks: isSaid, using })
  if (isShown && (last.hasTasks !== isSaid || !isSame(last.using, using))) setLast({ hasTasks: isSaid, using })
  const hasTasks = isShown ? isSaid : last.hasTasks
  const used = isShown ? using : last.using

  const rows = tasks.map((task) => {
    const { workflow, chat } = task
    const goes =
      chat?.onOpen ?? (workflow ? () => onWorkflow(workflow.toolCallId) : openDetail && (() => openDetail(task.id)))
    const onOpen = goes && (() => (setOpen(false), goes()))
    return (
      <li key={task.id}>
        <TaskRow task={task} agentIcon={agentIcon} onStop={onStop} onSee={onSee} onOpen={onOpen} />
      </li>
    )
  })
  const title = goal || wakes.length > 0 ? "In this chat" : TITLE
  const before = (
    <>
      {goal && <GoalRow goal={goal} onGoal={onGoal} />}
      {wakes.map((wake) => (
        <WakeRow key={`${wake.at} ${wake.what}`} wake={wake} />
      ))}
    </>
  )
  return (
    <div
      data-slot="background-shelf"
      data-shown={isShown || undefined}
      data-room={hasRoom || undefined}
      data-given-back={room.isGivenBack || undefined}
      inert={!isShown}
    >
      <div data-slot="background-line">
        {hasLine ? (
          <div data-slot="background">{instead?.line}</div>
        ) : (
          <>
            {hasTasks && (
              <button
                ref={button}
                type="button"
                data-slot="background"
                aria-haspopup="dialog"
                aria-expanded={open}
                data-goal={mark === "goal" || said.isShort || undefined}
                aria-label={alsoFailed > 0 ? `${words}, ${alsoFailed} failed` : words}
                onMouseDown={keepWriting}
                onClick={() => setOpen(!open)}
              >
                {mark === "goal" ? (
                  <TargetIcon />
                ) : mark === "wake" ? (
                  <ClockIcon />
                ) : mark === "waiting" ? (
                  <span data-slot="state-mark">
                    <span data-state-dot="waiting" />
                  </span>
                ) : (
                  // Its words say that something runs: nothing turns for it.
                  mark !== "running" && <StateMark state={mark} />
                )}
                {/* The name of what is used needs the room, on a phone above all. */}
                <span>{used.length > 0 || said.isShort ? words.replace(" in background", "") : words}</span>
                {alsoFailed > 0 && <i />}
              </button>
            )}
            {used.map((one) => (
              <UsingItem key={one.id} {...one} isAlone={!hasTasks && used.length === 1} />
            ))}
          </>
        )}
      </div>
      {phone ? (
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogContent className="gap-3">
            <DialogHeader>
              <DialogTitle>{title}</DialogTitle>
            </DialogHeader>
            <DialogScroll className="px-0">
              {before}
              <ul data-slot="task-list">{rows}</ul>
            </DialogScroll>
          </DialogContent>
        </Dialog>
      ) : (
        <Popover
          open={open}
          onOpenChange={(to, { event }) => {
            // The button closes it by itself.
            if (to || !button.current?.contains(event.target as Node | null)) setOpen(to)
          }}
        >
          <PopoverContent
            anchor={button}
            side="top"
            align="start"
            aria-label={title}
            className="max-h-[min(28rem,var(--available-height))] w-[380px] max-w-(--available-width) overflow-y-auto p-1.5"
          >
            <h2 className="px-2.5 pt-1.5 pb-1 text-xs font-medium text-muted-foreground">{title}</h2>
            {before}
            <ul data-slot="task-list">{rows}</ul>
          </PopoverContent>
        </Popover>
      )}
    </div>
  )
}

/** Whoever is writing goes on. */
const keepWriting = (event: MouseEvent) => event.preventDefault()

const isSame = (a: Using[], b: Using[]) =>
  a.length === b.length && a.every(({ id, name }, at) => id === b[at]!.id && name === b[at]!.name)

/** `isAlone`: it has the line for itself, and room to say what it is. */
function UsingItem({ icon, name, words: given, onShow, onStop, isAlone }: Using & { isAlone: boolean }) {
  const said = given ?? `Using ${name}`
  const words = (
    <>
      {icon}
      {!isAlone && onShow ? <b>{name}</b> : <span>{isAlone ? said : name}</span>}
      {isAlone && onShow && <b>Show</b>}
    </>
  )
  return (
    <div data-slot="using" data-alone={isAlone || undefined}>
      {onShow ? (
        <button
          type="button"
          data-slot="background"
          aria-label={`Show ${name}, which the agent uses`}
          onMouseDown={keepWriting}
          onClick={onShow}
        >
          {words}
        </button>
      ) : (
        <span data-slot="background" title={name}>
          {words}
        </span>
      )}
      {onStop && (
        <button
          type="button"
          data-slot="background"
          aria-label={`Stop using ${name}`}
          onMouseDown={keepWriting}
          onClick={onStop}
        >
          <b>Stop</b>
        </button>
      )}
    </div>
  )
}

/** Whether the room of the line stays without it: once it came in this turn. */
function useKeptRoom(isShown: boolean, turn: string | undefined): boolean {
  const [keptIn, setKeptIn] = useState<string | undefined | null>(null)
  const [before, setBefore] = useState({ isShown, turn })
  if (before.isShown !== isShown || before.turn !== turn) {
    setBefore({ isShown, turn })
    if (isShown && before.turn === turn) setKeptIn(turn)
  }
  // One from the turn before may be about to go, as that a task failed: that is told a moment after the prompt.
  useEffect(() => {
    if (!isShown) return
    const timer = setTimeout(() => setKeptIn(turn), CARRIED_MS)
    return () => clearTimeout(timer)
  }, [isShown, turn])
  return keptIn === turn
}

/** The last one has just ended, and none failed. */
function useJustDone(running: number, isDone: boolean): boolean {
  const [before, setBefore] = useState(running)
  const [now, setNow] = useState(false)
  if (before !== running) {
    setBefore(running)
    setNow(running === 0 && isDone)
  }
  useEffect(() => {
    if (!now) return
    const timer = setTimeout(() => setNow(false), DONE_MS)
    return () => clearTimeout(timer)
  }, [now])
  return now && isDone
}
