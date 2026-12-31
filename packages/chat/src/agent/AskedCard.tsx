import type { AskAbout, AskCard } from "@veynode/protocol"
import { AppSticker, Button, Spinner, Sticker, type StickerKind, CommandWords } from "@veynode/ui"
import { MessageResponse } from "@veynode/ui/markdown"
import { CheckIcon, XIcon } from "lucide-react"
import { createContext, use } from "react"

import { AppIconContext } from "../apps/AppCard"
import { AskHead } from "../parts/AskHead"
import { useKept } from "../parts/kept"
import { LongText } from "../parts/LongText"
import { isAsking } from "./rows"
import { textOf } from "./steps"
import type { ToolItem } from "./timeline"
import { isBeingAllowed } from "./ToolStep"
import type { OnAnswer } from "./types"

const STICKERS: Record<AskAbout, StickerKind> = {
  terminal: "terminal",
  page: "globe",
  tabs: "tabs",
  task: "calendar",
  later: "hourglass",
  chat: "cards",
  agent: "robot",
  settings: "gear",
}

/**
 * The computer whose system asks, the one of the chat or the one called `at`. `away`: its name, where the person is not at
 * it. `open`: opens its settings once more; undefined while it cannot be reached.
 */
export type SystemAt = (at: string | undefined) => { away?: string | undefined; open?: (() => void) | undefined }
export const SystemContext = createContext<SystemAt>((away) => ({ away }))

export type AskedItem = ToolItem & { card: AskCard }

/**
 * An agent wants to do something in Veynode itself: what, with which consequence, and on a click the rest. It is the card
 * of `TakeoverCard`, with a yes in place of what the person does by hand, and stays when it is answered.
 */
export function AskedCard({ item, onAnswer }: { item: AskedItem; onAnswer: OnAnswer }) {
  const { id, card, ask, status } = item
  const { about, command, open = false, ends = false, system } = card
  const [told, setTold] = useKept(`${id} asked`, open)
  const drawApp = use(AppIconContext)
  const systemAt = use(SystemContext)
  const asks = isAsking(item)
  const isDoing = isBeingAllowed(item)
  const { away, open: openSystem } = system ? systemAt(system.at) : {}
  // Only the page knows whether the person is at that computer.
  const title = system ? `Let agents use apps on ${away ?? "this Mac"}` : item.title
  const line = asks && away !== undefined ? `Someone has to click this at ${away}` : card.line
  const no = ask?.options.find(({ kind }) => kind.startsWith("reject"))
  const yes = ask?.options.find(({ kind }) => kind.startsWith("allow"))
  const answer = (optionId: string) => () => ask && onAnswer(ask.requestId, { kind: "option", optionId })
  const icon =
    typeof about === "string" ? (
      <Sticker kind={system ? "pointer" : STICKERS[about]} size={40} />
    ) : about.logo === undefined ? (
      drawApp(about.app, 40)
    ) : (
      <AppSticker name={about.app} logo={about.logo} size={40} flat={false} />
    )
  const runs = command !== undefined && (
    <div data-slot="takeover-command">
      <code aria-label="What it runs">
        <CommandWords command={command} />
      </code>
    </div>
  )
  const ways = asks && (
    <div data-slot="takeover-ways">
      {no && (
        <Button variant="ghost" className="text-muted-foreground" onClick={answer(no.optionId)}>
          {no.name}
        </Button>
      )}
      {yes && (
        <Button className="ml-auto" variant={ends ? "destructive" : "default"} onClick={answer(yes.optionId)}>
          {system && away !== undefined ? `Open settings on ${away}` : yes.name}
        </Button>
      )}
    </div>
  )
  return (
    <section data-slot="takeover" data-state={asks || isDoing ? "waiting" : "ended"} aria-label={title}>
      <AskHead
        icon={icon}
        title={title}
        state={
          <>
            {asks ? (
              <span data-state-dot="waiting" className="flex-none" />
            ) : isDoing ? (
              <Spinner className="size-3.5" />
            ) : (
              <EndSign item={item} />
            )}
            {/* Unfolded, all of the line is there too. */}
            <span className={told ? undefined : "truncate"}>
              {asks || isDoing ? line : `${endOf({ ask, status })} · ${line}`}
            </span>
          </>
        }
        open={told}
        onOpenChange={setTold}
      >
        <LongText
          name={id}
          title={title}
          note={line}
          answers={
            <>
              {runs}
              {ways}
            </>
          }
        >
          <MessageResponse className="text-sm">{textOf(item)}</MessageResponse>
        </LongText>
      </AskHead>
      {runs}
      {ways}
      {isDoing && openSystem && (
        <div data-slot="takeover-ways">
          <Button variant="ghost" onClick={openSystem}>
            Show the window again
          </Button>
        </div>
      )}
    </section>
  )
}

function endOf({ ask, status }: Pick<ToolItem, "ask" | "status">): string {
  if (ask?.answer === "declined") return "Declined"
  if (ask?.answer !== "allowed") return "Not answered"
  return status === "failed" ? "Did not work" : "Allowed"
}

function EndSign({ item: { ask, status } }: { item: ToolItem }) {
  if (ask?.answer === "allowed" && status !== "failed") return <CheckIcon aria-hidden className="size-3.5 flex-none" />
  return <XIcon aria-hidden className="size-3.5 flex-none" />
}
