import {
  Button,
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  Marker,
  MarkerContent,
  type StickerKind,
  Switch,
  timeOf,
  atTimeOf,
} from "@veynode/ui"
import {
  ChevronDownIcon,
  CircleAlertIcon,
  CloudAlertIcon,
  FileTextIcon,
  GitBranchIcon,
  LaptopIcon,
  HourglassIcon,
  KeyRoundIcon,
  type LucideIcon,
  MessageSquarePlusIcon,
  OctagonMinusIcon,
  SquareTerminalIcon,
  UnplugIcon,
} from "lucide-react"
import { createContext, type ReactElement, type ReactNode, use, useState } from "react"

import { CardLine } from "../parts/CardLine"
import { Elapsed } from "../parts/Elapsed"
import { useKept } from "../parts/kept"
import { MoreWays } from "../parts/MoreWays"
import { TalkCard } from "../parts/TalkCard"
import { canRetry, type Trouble } from "./failures"
import type { NoticeItem } from "./timeline"
import { useIsPast } from "./use-is-past"

/** Asks for the same again. It is over when the agent is at it, or when the person was told why not. */
export type OnRetry = () => Promise<void>
export const RetryContext = createContext<OnRetry | null>(null)

/** Leads to where the person signs in to the agent. `itself`: to the one with this id, by its own program. `hasKey`: with a key. */
export type OnSignIn = (how: { itself?: string | undefined; hasKey?: boolean | undefined }) => void
export const SignInContext = createContext<OnSignIn | null>(null)

/** Goes to another chat, by its id. */
export const ChatContext = createContext<((id: string) => void) | null>(null)

/** Draws the icon of the computer where another chat is. */
export type DrawComputer = (chat: { id: string; name: string }) => ReactNode
export const DrawComputerContext = createContext<DrawComputer | null>(null)

/** Opens what chooses the model. */
export const ChangeModelContext = createContext<(() => void) | null>(null)

/** Has the agent ask before it does something, instead of what checks that in its place. `name`: what it calls that mode. */
export type AskFirst = { name: string; onChoose: () => void }
export const AskFirstContext = createContext<AskFirst | null>(null)

/**
 * Whether the session goes on by itself when its limit resets. `at`: when, or null. It is over as `OnRetry`. Keep it the
 * same as long as `at` is.
 */
export type GoOn = { at: number | null; onChange: (on: boolean) => Promise<void> }
export const GoOnContext = createContext<GoOn | null>(null)

/** The thing each is about, on the card and before the line. One without has the sign that something went wrong. */
const THINGS: Partial<Record<Trouble, [StickerKind, LucideIcon]>> = {
  limit: ["hourglass", HourglassIcon],
  busy: ["hourglass", HourglassIcon],
  service: ["cloud", CloudAlertIcon],
  connection: ["plug", UnplugIcon],
  sign_in: ["key", KeyRoundIcon],
  full: ["newChat", MessageSquarePlusIcon],
  length: ["doc", FileTextIcon],
  refusal: ["stop", OctagonMinusIcon],
  stopped: ["terminal", SquareTerminalIcon],
  restarted: ["laptop", LaptopIcon],
  unchecked: ["cloud", CloudAlertIcon],
}
const thingOf = ({ about }: NoticeItem) => (about ? THINGS[about] : undefined)

/** The quiet line under what a notice says. */
export const detailOf = ({ detail, resetsAt }: NoticeItem) =>
  resetsAt === undefined ? detail : `Resets ${timeOf(resetsAt)}`

/** What is said beside the talk: one quiet text. So is a failure after which the talk went on. */
export function NoticeLine({ item }: { item: NoticeItem }) {
  const { tone, title, detail, chat } = item
  // What the agent said of it itself is for whoever wants to know more.
  const [open, setOpen] = useKept(`${item.id} words`, false)
  const goTo = use(ChatContext)
  const drawComputer = use(DrawComputerContext)
  if (item.summary)
    return (
      <Marker variant="separator" data-status={item.summary} className="py-2 text-sm tabular-nums">
        {/* Why it failed is often long, and the line stays one line. */}
        <MarkerContent>{detail && item.summary !== "failed" ? `${title} · ${detail}` : title}</MarkerContent>
        {item.startedAt !== undefined && (
          // With its room from the beginning, or the words would move as it comes.
          <span className="min-w-[3ch] flex-none">
            <Elapsed since={item.startedAt} />
          </span>
        )}
      </Marker>
    )
  if (chat)
    return (
      <div data-slot="branched">
        {chat.isElsewhere ? (drawComputer?.(chat) ?? <LaptopIcon aria-hidden />) : <GitBranchIcon aria-hidden />}
        <span>{title}</span>
        {goTo ? (
          <button type="button" onClick={() => goTo(chat.id)}>
            {chat.name}
          </button>
        ) : (
          <b>{chat.name}</b>
        )}
      </div>
    )
  if (tone === "info")
    return (
      <Marker className="text-sm">
        <MarkerContent>
          {title}
          {detail && <span className="block opacity-80">{detail}</span>}
        </MarkerContent>
      </Marker>
    )
  const words = item.words ?? detail
  const Mark = thingOf(item)?.[1] ?? CircleAlertIcon
  return (
    <Collapsible data-slot="failed" open={open} onOpenChange={setOpen}>
      <div data-slot="failed-line" data-fold-row="">
        <Mark aria-hidden />
        {words ? (
          // The Tab key goes past what only folds.
          <CollapsibleTrigger tabIndex={-1} data-slot="failed-title">
            <span>{title}</span>
            <ChevronDownIcon data-chevron aria-hidden />
          </CollapsibleTrigger>
        ) : (
          <p data-slot="failed-title">
            <span>{title}</span>
          </p>
        )}
      </div>
      {words && (
        <CollapsibleContent>
          <p data-slot="failure-words">{words}</p>
        </CollapsibleContent>
      )}
    </Collapsible>
  )
}

/** The work is not done, and this is why: what happened in one sentence, what helps, and in its last line the way on. */
export function FailureCard({ item }: { item: NoticeItem }) {
  const { tone, title, words } = item
  const [asking, setAsking] = useState(false)
  const retry = use(RetryContext)
  const retries = retry !== null && canRetry(item)
  const signIn = use(SignInContext)
  const signsIn = signIn !== null && (item.canSignIn === true || item.signsInTo !== undefined)
  const changeModel = use(ChangeModelContext)
  const changesModel = changeModel !== null && item.needsModel === true
  const askFirst = use(AskFirstContext)
  const asksFirst = askFirst !== null && item.about === "unchecked"
  const isPast = useIsPast(item.resetsAt)
  const goOn = use(GoOnContext)
  const detail = isPast
    ? "You can go on now"
    : item.resetsAt !== undefined && goOn && goOn.at !== null
      ? `Continues ${atTimeOf(goOn.at)}`
      : detailOf(item)
  // Also while the page has no way on, as when the computer cannot be reached: the card stays as high.
  const has =
    words ||
    item.canSignIn ||
    item.signsInTo !== undefined ||
    item.needsModel ||
    item.about === "unchecked" ||
    canRetry(item) ||
    item.resetsAt !== undefined
  const switches = item.resetsAt !== undefined && goOn !== null && !(isPast && goOn.at === null)
  const details = (button: ReactElement<{ children?: ReactNode }>) =>
    words && (
      <MoreWays title={title} name="Details" why={<p data-slot="failure-words">{words}</p>} ways={[]} button={button} />
    )
  return (
    <TalkCard
      sticker={thingOf(item)?.[0]}
      failed={tone === "error"}
      title={title}
      detail={detail}
      // The words change with the switch and with the time.
      oneLine={item.resetsAt !== undefined}
    >
      {has && (
        <CardLine
          ways={
            <>
              {switches && details(<Button size="icon-sm" variant="ghost" className="text-muted-foreground" />)}
              {signsIn && (
                <Button
                  size="sm"
                  variant={changesModel ? "outline" : "default"}
                  onClick={() => signIn({ itself: item.signsInTo, hasKey: item.hasKey })}
                >
                  {item.hasKey ? "Change key" : "Sign in"}
                </Button>
              )}
              {changesModel && (
                <Button size="sm" onClick={changeModel}>
                  Change model
                </Button>
              )}
              {asksFirst && (
                <Button size="sm" onClick={askFirst.onChoose}>
                  Switch to {askFirst.name}
                </Button>
              )}
              {retries && (
                <Button
                  size="sm"
                  // Before the limit resets it seldom helps.
                  variant={signsIn || changesModel || asksFirst || (item.resetsAt && !isPast) ? "outline" : "default"}
                  disabled={asking}
                  onClick={() => {
                    setAsking(true)
                    void retry().finally(() => setAsking(false))
                  }}
                >
                  Try again
                </Button>
              )}
            </>
          }
        >
          {switches ? (
            <GoOnSwitch goOn={goOn} />
          ) : (
            details(
              <Button data-at-start="" size="sm" variant="ghost">
                Details
              </Button>,
            )
          )}
        </CardLine>
      )}
    </TalkCard>
  )
}

/** It is the person's to say: what there is after the reset is used up without them. */
function GoOnSwitch({ goOn }: { goOn: GoOn }) {
  const [asked, setAsked] = useState<boolean>()
  return (
    <label data-slot="go-on">
      <Switch
        aria-label="Continue when the limit resets"
        checked={asked ?? goOn.at !== null}
        onCheckedChange={(on) => {
          setAsked(on)
          void goOn.onChange(on).finally(() => setAsked(undefined))
        }}
      />
      <span className="truncate">Continue</span>
    </label>
  )
}
