import type { BackgroundTask, Command } from "@veynode/protocol"
import { Fragment, memo, type ReactNode, use, useEffect, useMemo, useRef, useState } from "react"

import { AppsContext } from "../apps/AppCard"
import { type Around, type Arrival, MessageList, type Quoting, type ReadingPlace } from "../transcript/MessageList"
import { type Said, Spoken } from "../transcript/Spoken"
import type { GoTo, PlaceInRow } from "../transcript/use-go-to"
import { AgentRow } from "./AgentRow"
import { LastLine } from "./LastLine"
import { detailOf } from "./NoticeLine"
import { agentRowHeight, agentSamples } from "./row-heights"
import { RowContexts, type RowParts } from "./RowContexts"
import {
  firstQuestion,
  isStill,
  isUnanswered,
  lastTurnAt,
  roomHeldFor,
  rowsOf,
  type Watched,
  withWatched,
  wordsBefore,
} from "./rows"
import { beforeMoreWords, type Timeline, type TimelineItem } from "./timeline"
import type { TaskActions } from "./TaskRow"
import { TurnEnd } from "./TurnEnd"
import { CommandsContext } from "./commands"
import { ShiningContext } from "./ultracode"
import { useDensity } from "./use-density"
import { WaitingPrompts, type WaitingPromptsProps } from "./WaitingPrompts"
import { TasksContext } from "./workflow"

const NO_COMMANDS: Command[] = []
const NOTHING: Watched[] = []

export type AgentTranscriptProps = ReadingPlace &
  RowParts & {
    timeline: Timeline
    /** What the person wrote while the agent works, and what they can do with it. */
    waiting?: WaitingPromptsProps | undefined
    quoting?: Quoting | undefined
    /**
     * Up to where the timeline is history, as entries that were read again after a while away: it does not arrive. What
     * is there when the transcript opens is history in any case.
     */
    history?: number | undefined
    /** Reads the part of the log before the timeline: see `MessageList`. */
    onEarlier?: ((around: Around, isClose: boolean) => void) | undefined
    /** Reads the part of the log after a timeline that was cut. */
    onLater?: ((around: Around) => void) | undefined
    /** Reads the end of the log then. */
    onToEnd?: (() => Promise<void>) | undefined
    /** Reads a pending question beyond the cut, even if it is far from the end. */
    onReadAt?: ((seq: number) => Promise<boolean>) | undefined
    /** It can come now: without a connection it waits for that, and nothing says that it is on its way. */
    earlierComes?: boolean | undefined
    /** The App that runs in the conversation itself, by its id, and how high it is. */
    inline?: { id: string; height: number } | undefined
    /** The pages and screens that the agent uses, with a line each. */
    watched?: Watched[] | undefined
    /** Draws that. Keep it the same function. */
    drawWatched?: ((card: Watched) => ReactNode) | undefined
    /** The commands of the agent: a prompt that names one shows it. */
    commands?: Command[] | undefined
    /** The words that do something in a prompt to this agent (see `wordsThatShine`). */
    shining?: RegExp | undefined
    /** What the agent does in the background. Undefined: nobody knows. */
    tasks?: BackgroundTask[] | undefined
    onStopTask?: TaskActions["onStop"]
    /** The entry of a message that is being changed: what came after it is about to go, and looks so. */
    editing?: number | undefined
    /** Brings an item into view, by its id, or a `place` in its row: another object each time it is asked for. */
    shows?: { id: string; place?: PlaceInRow | undefined } | undefined
    /**
     * A line of steps was pressed, by what a `StepsDialog` finds it with: it leads there, as on a phone. Without it a line
     * opens in place, and one that waits for the person always does. Keep it the same function.
     */
    onSteps?: ((line: string) => void) | undefined
    /**
     * Whether the person sent that message on this page. One from another device of theirs, or from another chat, takes
     * nobody away from what they read. Without it all are. Keep it the same function.
     */
    isFromHere?: ((id: string) => boolean) | undefined
  }

const always = () => true

/**
 * An agent's session, from the first prompt to what it does now. Put it in a ChatRoom.
 */
export function AgentTranscript({
  timeline,
  waiting,
  quoting,
  history = 0,
  onEarlier,
  onLater,
  onToEnd,
  onReadAt,
  earlierComes,
  inline,
  watched = NOTHING,
  drawWatched,
  cwd,
  retrying,
  commands = NO_COMMANDS,
  shining,
  tasks,
  onStopTask,
  editing,
  shows,
  sent,
  onChat,
  drawComputer,
  setsUp,
  onRetry,
  onSignIn,
  onChangeModel,
  askFirst,
  goOn,
  onAnswer,
  onPicture,
  onSteps,
  readWhole,
  drawPicture,
  drawLinked,
  drawPoster,
  drawVideo,
  onMedia,
  onShown,
  isFromHere = always,
  ...place
}: AgentTranscriptProps) {
  const { cut } = timeline
  const [{ first, was }, setFirst] = useState({ first: timeline.seq, was: history })
  // The end of its log is gone, as a message was changed: what is in its place now is news.
  if (was !== history) setFirst({ first: Number.isFinite(was) ? Math.min(first, history) : first, was: history })
  const opened = Math.max(first, history)
  // The last answer is measured as it grows. Let it read the new words without laying out all the other rows again.
  const base = beforeMoreWords(timeline)
  const { plain, question, still, holdsRoom, prompt, began, said } = useMemo(() => {
    const plain = rowsOf(base)
    const last = plain.at(-1)
    const began = base.items[lastTurnAt(base.items)]
    return {
      plain,
      question: firstQuestion(plain, base.cut),
      // A line of steps says it itself.
      still: isStill(base, last) && last?.still === undefined,
      holdsRoom: roomHeldFor(base),
      prompt: plain.findLast(({ item }) => item.kind === "prompt")?.item,
      began,
      said: began && wordsBefore(plain, began.id),
    }
  }, [base])
  const density = useDensity()
  const app = inline?.id
  const height = inline?.height
  const rows = useMemo(
    () =>
      withWatched(plain, watched).map((one) => {
        const { item } = one
        const row = editing !== undefined && item.seq > editing ? { ...one, goes: true } : one
        if (item.kind === "image" || (item.kind === "prompt" && item.images.length > 0)) return { ...row, density }
        return app !== undefined && item.kind === "tool" && item.app?.id === app ? { ...row, appHeight: height } : row
      }),
    [plain, watched, editing, density, app, height],
  )
  const newest = timeline.items.at(-1)
  const more = base !== timeline && newest?.kind === "text" ? newest : undefined
  const last = rows.at(-1)
  const end = more && last ? { ...last, item: more } : last
  const reply =
    !cut && end?.item.kind === "text" && (end.live || end.endedAt !== undefined)
      ? { id: end.id, length: end.item.text.length, done: !end.live }
      : undefined
  // It was asked to go on, and nothing came of that yet.
  const again = newest?.kind === "notice" && newest.past === true

  const apps = use(AppsContext) !== null
  // One that waited has come already.
  const risen =
    prompt?.kind === "prompt" && prompt.seq > opened && !prompt.waited && isFromHere(prompt.id) ? prompt.id : undefined
  const begun =
    began?.kind === "prompt" && began.seq > opened && (began.waited || !isFromHere(began.id)) ? began.id : undefined
  const queue = waiting?.queue
  /** Those that waited when the log was read, also when it is read again: they are history as well. */
  const [{ before, by }, setBefore] = useState(() => ({ before: new Set(queue?.map(({ id }) => id)), by: history }))
  if (by !== history) setBefore({ before: new Set([...before, ...(queue ?? []).map(({ id }) => id)]), by: history })
  const arrivals = useMemo<Arrival[]>(
    () => [
      ...(begun === undefined ? [] : [{ id: begun, how: "begun" as const, said }]),
      ...(risen === undefined ? [] : [{ id: risen, how: "sent" as const }]),
      ...(queue ?? [])
        .filter(({ id }) => !before.has(id))
        .map(({ id }) => ({ id, how: isFromHere(id) ? ("sent" as const) : ("received" as const) })),
    ],
    [begun, said, risen, queue, before, isFromHere],
  )

  const known = useMemo(() => (tasks ? { all: tasks, onStop: onStopTask } : null), [tasks, onStopTask])

  /** The row of the last turn that was stopped, once its end was seen. */
  const [seenEnd, setSeenEnd] = useState<string>()

  const goTo = useRef<GoTo>(null)
  // Not what was asked for before it was here.
  const [showed] = useState(shows)
  useEffect(() => {
    return shows && shows !== showed ? goTo.current?.(shows.id, shows.place) : undefined
  }, [shows, showed])

  return (
    <RowContexts
      {...{
        items: base.items,
        more,
        retrying,
        onRetry,
        onSignIn,
        onChangeModel,
        askFirst,
        goOn,
        readWhole,
        drawPicture,
        drawLinked,
        drawPoster,
        drawVideo,
        onMedia,
        onShown,
        sent,
        onChat,
        drawComputer,
        setsUp,
      }}
    >
      <CommandsContext value={commands}>
        <ShiningContext value={shining}>
          <TasksContext value={known}>
            <MessageList
              rows={rows}
              samples={agentSamples}
              height={(row, width, by) => agentRowHeight(row, width, by, apps)}
              arrivals={arrivals}
              still={timeline.seq <= opened}
              holdsRoom={holdsRoom}
              onEarlier={timeline.earlier && onEarlier}
              onLater={cut && onLater}
              onToEnd={cut && onToEnd}
              earlierComes={earlierComes}
              asks={
                question && {
                  row: question.row,
                  id: question.item.id,
                  read: question.row === undefined && onReadAt ? () => onReadAt(question.item.seq) : undefined,
                }
              }
              reply={reply}
              quoting={quoting}
              goTo={goTo}
              {...place}
              after={
                end && (
                  <>
                    <LastLine
                      end={end}
                      at={still ? timeline.at : undefined}
                      again={again}
                      arrives={end.item.kind === "prompt" && end.item.seq > opened && !again}
                      // Why it takes long is said then.
                      unanswered={!retrying && isUnanswered(timeline) ? { onChangeModel, onRetry } : undefined}
                    />
                    <div className="h-2" />
                  </>
                )
              }
              foot={waiting && (end || waiting.setup) && <WaitingPrompts {...waiting} />}
            >
              {({
                id,
                item,
                steps,
                still,
                fails,
                pictures,
                nested,
                time,
                live,
                running,
                watched,
                ends,
                endedAt,
                latest,
              }) => (
                <>
                  <AgentRow
                    item={item}
                    steps={steps}
                    still={still}
                    fails={fails}
                    pictures={pictures}
                    nested={nested}
                    time={time}
                    live={live}
                    running={running}
                    cwd={cwd}
                    onAnswer={onAnswer}
                    onPicture={onPicture}
                    onSteps={onSteps}
                  />
                  {watched?.map((card) => (
                    <Fragment key={card.id}>{drawWatched?.(card)}</Fragment>
                  ))}
                  <TurnEnd
                    words={ends}
                    at={endedAt}
                    latest={latest}
                    // That a turn was stopped is a row of its own.
                    isNew={latest && item.kind === "notice" && item.seq > opened && id !== seenEnd}
                    onSeen={() => setSeenEnd(id)}
                  />
                </>
              )}
            </MessageList>
            <Heard timeline={base} opened={opened} asks={question?.item} />
          </TasksContext>
        </ShiningContext>
      </CommandsContext>
    </RowContexts>
  )
}

/** What is said to screen readers: what the agent waits for, that it works, and its words when they are complete. */
const Heard = memo(function Heard({
  timeline: { items, running, seq },
  opened,
  asks,
}: {
  timeline: Timeline
  opened: number
  asks: TimelineItem | undefined
}) {
  // Not what a subagent says to itself.
  const own = items.filter((item) => item.parent === undefined)
  const last = own.at(-1)
  // An answer that was being written when the page opened is news when it is done.
  const [begun] = useState(() => (running && last?.kind === "text" ? last.id : undefined))
  const news = own
    .slice(own.findLastIndex((item) => item.kind === "prompt") + 1)
    .filter((item) => (item.seq > opened || item.id === begun) && !(item.kind === "notice" && item.past))
    .flatMap((item): Said[] => {
      if (item.kind === "notice")
        return [{ id: item.id, text: `${item.title} ${detailOf(item) ?? ""}`, alert: item.tone !== "info" }]
      if (item.kind === "setup") return [{ id: item.id, text: `${item.setup.project} is ready` }]
      return item.kind === "text" && !(running && item === last) ? [{ id: item.id, text: item.text }] : []
    })
  const asked = asks ? askedIn(asks) : ""
  const status = asks
    ? `Needs your answer: ${asked}`
    : running
      ? "Working"
      : seq > opened && last?.kind !== "notice"
        ? "Done"
        : ""
  return <Spoken status={status} news={news} />
})

function askedIn(item: TimelineItem): string {
  if (item.kind === "question") return item.message
  if (item.kind === "takeover") return item.takeover.task
  if (item.kind === "secret") return item.secret.what
  return item.kind === "tool" ? item.title : ""
}
