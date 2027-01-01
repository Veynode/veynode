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
 * of `TakeoverCard`, with a yes in place of what the person does by hand, and stays when it is answered, as high as it was.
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
  const yesButton = yes && (
    <Button
      size="sm"
      aria-label={system && away !== undefined ? `Open settings on ${away}` : undefined}
      variant={ends ? "destructive" : "default"}
      onClick={answer(yes.optionId)}
    >
      {system && away !== undefined ? "Open settings" : yes.name}
    </Button>
  )
  const now = asks ? "Waiting" : isDoing ? "Working" : endOf({ ask, status })
  return (
    <section data-slot="takeover" data-state={asks || isDoing ? "waiting" : "ended"} aria-label={title}>
      <AskHead
        icon={icon}
        title={title}
        line={line}
        first={line === "" ? "title" : "line"}
        state={
          <>
            {asks ? (
              <span data-state-dot="waiting" className="flex-none" />
            ) : isDoing ? (
              <Spinner className="mx-px size-3 flex-none" />
            ) : (
              <EndSign item={item} />
            )}
            <span className="truncate">{now}</span>
          </>
        }
        ways={
          asks ? (
            <>
              {no && (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className="text-muted-foreground"
                  aria-label={no.name}
                  title={no.name}
                  onClick={answer(no.optionId)}
                >
                  <XIcon />
                </Button>
              )}
              {yesButton}
            </>
          ) : (
            isDoing &&
            openSystem && (
              <Button size="sm" variant="ghost" aria-label="Show the window again" onClick={openSystem}>
                Show again
              </Button>
            )
          )
        }
        more={{
          open: told,
          onOpenChange: setTold,
          content: (
            <LongText
              name={id}
              title={title}
              note={line}
              answers={
                <>
                  {runs}
                  {asks && (
                    <div data-slot="takeover-ways">
                      {no && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-muted-foreground"
                          onClick={answer(no.optionId)}
                        >
                          {no.name}
                        </Button>
                      )}
                      {yesButton}
                    </div>
                  )}
                </>
              }
            >
              <MessageResponse className="text-sm">{textOf(item)}</MessageResponse>
            </LongText>
          ),
        }}
      >
        {runs}
      </AskHead>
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
