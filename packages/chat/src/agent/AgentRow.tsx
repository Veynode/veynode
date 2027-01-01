import { linkedPicture, mediaType } from "@veynode/protocol"
import { Bubble, BubbleContent, Message, MessageContent } from "@veynode/ui"
import { type DrawLinked, DrawLinkedContext, MessageResponse } from "@veynode/ui/markdown"
import { createContext, memo, type ReactNode, use, useCallback, useEffect, useRef, useState } from "react"

import { LongText } from "../parts/LongText"
import { ThinkingLine } from "../parts/ThinkingLine"
import { TimeMark } from "../parts/TimeMark"
import { arrived, useOpening } from "../transcript/use-glide"
import { AskedCard } from "./AskedCard"
import { AttachedFile } from "./AttachedFile"
import { SaidText } from "./mentions"
import { FailureCard, NoticeLine } from "./NoticeLine"
import { useKept } from "../parts/kept"
import { DrawLinkedPictureContext, OpenMediaContext, pictureId } from "./pictures"
import { CardPicture, MadePictures, type OnPicture, Picture } from "./PictureTiles"
import { PlanList } from "./PlanList"
import { QuestionCard } from "./QuestionCard"
import { isAsking, type Row } from "./rows"
import { SecretCard } from "./SecretCard"
import { SetupCard } from "./SetupCard"
import { SentEnd } from "./SentEnd"
import { SentPile } from "./SentPile"
import { SentCommand } from "./SentCommand"
import { ShownCard } from "./ShownCard"
import { SentTextPart } from "./SentTextPart"
import { ShowMore } from "./ShowMore"
import { StepRun } from "./StepRun"
import { editsOf } from "./steps"
import { TakeoverStep } from "./TakeoverStep"
import { ThinkingContext } from "./thinking"
import {
  cardsOf,
  isWorkflow,
  loosePictures,
  type PromptItem,
  type SentFile,
  type TextItem,
  type ThoughtItem,
  type TimelineItem,
} from "./timeline"
import { ToolStep } from "./ToolStep"
import { VideoTile } from "./VideoTile"
import { ShiningContext } from "./ultracode"
import type { OnAnswer } from "./types"
import { WorkflowCard } from "./WorkflowCard"

const AGENT = { sticker: "terminal" } as const
export const NONE: TimelineItem[] = []

export type AgentRowProps = Pick<Row, "item" | "nested" | "live" | "running"> & {
  steps?: Row["steps"]
  still?: Row["still"]
  fails?: Row["fails"]
  pictures?: Row["pictures"]
  time?: string | undefined
  /** A message that the agent has not read yet: it has no time and no place in the log, so nothing is under it. */
  unsent?: boolean | undefined
  cwd: string
  onAnswer: OnAnswer
  onPicture?: OnPicture
  /** A line of steps leads to a dialog: see `AgentTranscript`. */
  onSteps?: ((line: string) => void) | undefined
}

/** One thing in an agent's session. How high it is, is worked out in row-heights.tsx: what changes here may change there. */
export const AgentRow = memo((props: AgentRowProps) => {
  const { item, steps, still, fails, pictures, nested, time, live, running, cwd, onAnswer, onPicture, onSteps } = props
  const [first] = steps ?? []
  // One alone is the line that it stays, so what was opened of it stays open. A changed file has another one then.
  const isAlone = steps?.length === 1 && first?.item.kind === "tool" && editsOf(first).length === 0
  if (steps && !isAlone)
    return (
      <StepRun id={item.id} steps={steps} live={live} still={still} cwd={cwd} onSteps={onSteps}>
        {(step) => (
          <AgentRow {...step} live={false} running={running} cwd={cwd} onAnswer={onAnswer} onPicture={onPicture} />
        )}
      </StepRun>
    )
  switch (item.kind) {
    case "prompt":
      if (item.asked) return <Asked item={item} time={time} />
      return <Prompt item={item} time={time} unsent={props.unsent} onPicture={onPicture} />
    case "text":
      return (
        <Message align="start">
          <MessageContent>
            <Bubble variant="ghost" className="w-full">
              <BubbleContent className="w-full">
                <Answer item={item} live={live} />
              </BubbleContent>
            </Bubble>
          </MessageContent>
        </Message>
      )
    case "image":
      return (
        <MadePictures
          pictures={(pictures ?? [item]).map(({ id, image }) => ({ id: pictureId(id), image }))}
          onOpen={onPicture}
        />
      )
    case "shown":
      return <ShownCard item={item} />
    case "thought":
      return (
        <Thought
          item={item}
          streaming={still !== undefined || (running && item.endedAt === undefined)}
          onSteps={onSteps}
        />
      )
    case "plan":
      return <PlanList entries={item.entries} running={running} />
    case "question":
      return <QuestionCard item={item} onAnswer={onAnswer} />
    case "takeover":
      return <TakeoverStep item={item} onAnswer={onAnswer} />
    case "secret":
      return <SecretCard item={item} onAnswer={onAnswer} />
    case "setup":
      return <SetupCard setup={item.setup} />
    case "notice":
      return fails ? <FailureCard item={item} /> : <NoticeLine item={item} />
    case "tool":
      if (item.card) return <AskedCard item={{ ...item, card: item.card }} onAnswer={onAnswer} />
      if (isWorkflow(item)) return <WorkflowCard item={item} onSteps={onSteps} />
      return (
        <ToolStep
          {...{ item, cwd, onAnswer, onPicture, onSteps }}
          waiting={nested.some(isAsking)}
          live={isAlone}
          still={still}
        >
          {nested.length > 0 && <Nested {...{ nested, live, running, cwd, onAnswer, onPicture, onSteps }} />}
        </ToolStep>
      )
  }
})
AgentRow.displayName = "AgentRow"

/** What a subagent did, one after the other. */
export function Nested({ nested, live, ...row }: Omit<AgentRowProps, "item">) {
  return nested.map((step) => (
    <AgentRow key={step.id} {...row} item={step} nested={NONE} live={live && step === nested.at(-1)} />
  ))
}

/** The live answer with what has come since its row was made. */
export const MoreWordsContext = createContext<TextItem | undefined>(undefined)

function Answer({ item, live }: { item: TextItem; live: boolean }) {
  const more = live ? use(MoreWordsContext) : undefined
  const { text, sizes } = more?.id === item.id ? more : item
  const draw = use(DrawLinkedPictureContext)
  const drawLinked = useCallback<DrawLinked>(
    (address, name) => {
      const path = linkedPicture(address)
      const told = path === undefined ? undefined : sizes?.[path]
      return draw && path !== undefined && told !== undefined ? draw({ path, address, name, told }) : undefined
    },
    [draw, sizes],
  )
  return (
    <DrawLinkedContext value={drawLinked}>
      <MessageResponse streaming={live} paths>
        {text}
      </MessageResponse>
    </DrawLinkedContext>
  )
}

export const secondsOf = ({ startedAt, endedAt = startedAt }: ThoughtItem) =>
  Math.max(1, Math.round((endedAt - startedAt) / 1000))

type ThoughtProps = Pick<AgentRowProps, "onSteps"> & { item: ThoughtItem; streaming: boolean }

function Thought({ item, streaming, onSteps }: ThoughtProps) {
  const [open, setOpen] = useKept(`${item.id} open`, false)
  const word = use(ThinkingContext)
  return (
    <ThinkingLine
      bot={AGENT}
      thought={{ seconds: secondsOf(item), text: item.text }}
      still={streaming ? { word, since: item.startedAt } : undefined}
      open={open && !onSteps}
      onOpenChange={onSteps ? () => onSteps(item.id) : setOpen}
      dialog={onSteps !== undefined}
    />
  )
}

type SentFileCardProps = Omit<SentFile, "opens" | "ran" | "pictures"> & { id: string; picture?: ReactNode }

/** A file that was sent. */
function SentFileCard({ picture, ...file }: SentFileCardProps) {
  const { id: _, at: __, video: ___, ...sent } = file
  if (picture)
    return (
      <div data-slot="sent-head" className="rounded-2xl bg-muted">
        {picture}
        <AttachedFile {...sent} sticker={null} className="py-2 pr-4 pl-2.5" />
      </div>
    )
  if (mediaType(sent.name) !== undefined) return <SentMedia {...file} />
  return <AttachedFile {...sent} className="bg-muted py-2 pr-4 pl-2.5" />
}

/** Videos that are cards in a message, as nobody here could tell how large they are: its page may change meanwhile. */
const cards = new Set<string>()

/**
 * A video or a sound that was sent. A press plays it. A video that this browser cannot read is a card until the node has
 * said how large it is, and opens to that once the message is in its place.
 */
function SentMedia({ id, at, video: film, ...sent }: Omit<SentFileCardProps, "picture">) {
  const open = use(OpenMediaContext)
  const box = useRef<HTMLDivElement>(null)
  const [isCard, setIsCard] = useState(film === undefined || cards.has(id))
  const [opens, setOpens] = useState(false)
  const waits = film === undefined && at === undefined
  useEffect(() => {
    if (waits) cards.add(id)
  }, [waits, id])
  useEffect(() => {
    if (!isCard || !film) return
    let isHere = true
    void arrived(box.current!).then(() => {
      cards.delete(id)
      if (!isHere) return
      setIsCard(false)
      setOpens(true)
    })
    return () => {
      isHere = false
    }
  }, [isCard, film, id])
  useOpening(box, opens, () => setOpens(false))
  const card = <AttachedFile {...sent} className="bg-muted py-2 pr-4 pl-2.5" />
  const play = open && at !== undefined ? () => open(at) : undefined
  return (
    <div ref={box} data-slot="sent-media" data-opens={opens ? "" : undefined}>
      {film && !isCard ? (
        <>
          <VideoTile id={id} name={sent.name} size={sent.size} path={at} video={film} onOpen={play} />
          {opens && (
            <div data-slot="sent-was" aria-hidden>
              {card}
            </div>
          )}
        </>
      ) : play ? (
        <button
          type="button"
          aria-label={`Play ${sent.name}`}
          className="max-w-full min-w-0 rounded-2xl text-left"
          onClick={play}
        >
          {card}
        </button>
      ) : (
        card
      )}
    </div>
  )
}

/** What a subagent was asked: long, and written for a model in Markdown. */
function Asked({ item: { id, text }, time }: { item: PromptItem; time: string | undefined }) {
  return (
    <div data-slot="sent">
      {time && <TimeMark>{time}</TimeMark>}
      <div data-slot="subagent-asked">
        <LongText name={id} title="What it was asked">
          <MessageResponse className="text-sm">{text}</MessageResponse>
        </LongText>
      </div>
    </div>
  )
}

type PromptProps = Pick<AgentRowProps, "time" | "unsent" | "onPicture"> & { item: PromptItem }

function Prompt({ item, time, unsent, onPicture }: PromptProps) {
  const [open, setOpen] = useKept(`${item.id} open`, false)
  const shining = use(ShiningContext)
  const loose = loosePictures(item)
  // In the last part of the message, to be beside that.
  const end = unsent ? undefined : <SentEnd item={item} />
  const endsWith = item.text ? "text" : item.files.length > 0 ? "file" : "pictures"
  return (
    <div data-slot="sent">
      {time && <TimeMark>{time}</TimeMark>}
      <Message align="end">
        <MessageContent className="items-end gap-2">
          {loose.length > 0 && (
            <div
              data-slot="sent-pictures"
              data-several={loose.length > 1 || undefined}
              data-last={endsWith === "pictures" || undefined}
            >
              {endsWith === "pictures" && end}
              {loose.map(([i, image]) => (
                <Picture key={i} id={pictureId(item.id, i)} image={image} onOpen={onPicture} />
              ))}
            </div>
          )}
          {cardsOf(item.files).map((files, card, cards) => {
            const last = endsWith === "file" && card === cards.length - 1
            const [{ opens, ran, pictures: [place] = [], ...sent }] = files as [SentFile]
            const i = item.files.indexOf(files[0]!)
            if (ran) return <SentCommand key={i} id={`${item.id} ${i}`} end={last && end} {...ran} />
            const shows = place === undefined ? undefined : item.images[place]
            const picture = shows && <CardPicture id={pictureId(item.id, place)} image={shows} onOpen={onPicture} />
            const file =
              files.length > 1 ? (
                <SentPile key={i} files={files} />
              ) : opens ? (
                <SentTextPart
                  key={i}
                  id={`${item.id} ${i}`}
                  name={sent.name}
                  app={sent.app}
                  picture={picture}
                  {...opens}
                />
              ) : (
                <SentFileCard key={i} id={`${item.id} ${i}`} picture={picture} {...sent} />
              )
            if (!last) return file
            return (
              <div key={i} data-slot="sent-last">
                {file}
                {end}
              </div>
            )
          })}
          {item.text && (
            <Bubble align="end">
              <BubbleContent>
                <div className="whitespace-pre-wrap">
                  <SaidText
                    text={open ? item.text : (item.short ?? item.text)}
                    mentions={item.mentions ?? []}
                    words={shining}
                  />
                </div>
                {item.short !== undefined && <ShowMore open={open} onOpenChange={setOpen} />}
              </BubbleContent>
              {end}
            </Bubble>
          )}
        </MessageContent>
      </Message>
    </div>
  )
}
