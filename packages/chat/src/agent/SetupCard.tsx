import type { Setup, SetupStep } from "@veynode/protocol"
import { Button, type StickerColor, type StickerKind } from "@veynode/ui"
import { CheckIcon } from "lucide-react"
import { createContext, use, useState } from "react"

import { CardLine } from "../parts/CardLine"
import { MoreWays } from "../parts/MoreWays"
import { StateMark } from "../parts/StateMark"
import { TalkCard } from "../parts/TalkCard"
import { setupInWords, type SetupWay } from "./setup-words"

/** Where the project of a chat comes to, and what can be done about it. */
export type SetsUp = {
  /** What that computer is called within a sentence, and what it looks like. */
  computer: string
  sticker: StickerKind
  color?: StickerColor | undefined
  /** Undefined while that computer cannot be asked. It is over when it was done, or the person was told why not. */
  onDo?: ((to: SetupWay) => Promise<void>) | undefined
}
export const SetsUpContext = createContext<SetsUp>({ computer: "this computer", sticker: "laptop" })

const MARKS = { next: "waiting", going: "running", done: "done", failed: "failed", skipped: "waiting" } as const

/**
 * How the project of a chat comes to its computer, and what the talk keeps of it. It is as high from the beginning to the
 * end: the steps are a bar of parts in its last line, and in words behind the three dots.
 */
export function SetupCard({ setup, agent = "the agent" }: { setup: Setup; agent?: string | undefined }) {
  const { computer, sticker, color, onDo } = use(SetsUpContext)
  const [asking, setAsking] = useState(false)
  const { title, detail, about, failed, steps, way, more, error, note } = setupInWords(setup, computer, agent)
  const { is, arrived, bytes } = setup
  const waits = asking || !onDo
  const choose = (to: SetupWay) => {
    setAsking(true)
    void onDo?.(to).finally(() => setAsking(false))
  }
  /** How much of a step is done. Undefined: that is not known. */
  const partOf = (kind: SetupStep) =>
    kind === "project" && arrived !== undefined && bytes ? Math.min(arrived / bytes, 1) : undefined
  return (
    <TalkCard
      oneLine
      sticker={about === "project" ? "folder" : sticker}
      color={about === "project" ? undefined : color}
      failed={failed}
      title={title}
      detail={detail}
    >
      <CardLine
        ways={
          <>
            <MoreWays
              title={title}
              name="Details"
              why={
                <>
                  <ul data-slot="setup-steps">
                    {steps.map(({ kind, is, name, end }) => (
                      <li key={kind} data-is={is}>
                        <StateMark state={MARKS[is]} />
                        <span>{name}</span>
                        {end && <span>{end}</span>}
                      </li>
                    ))}
                  </ul>
                  {error && <pre data-slot="setup-error">{error}</pre>}
                  {note && <p>{note}</p>}
                </>
              }
              ways={more.map(({ to, name }) => ({ name, disabled: waits, onChoose: () => choose(to) }))}
              button={<Button variant="ghost" size="icon-sm" className="text-muted-foreground" />}
            />
            {way && (
              <Button
                size="sm"
                variant={way.isMain ? "default" : "outline"}
                disabled={waits}
                onClick={() => choose(way.to)}
              >
                {way.name}
              </Button>
            )}
          </>
        }
      >
        {is === "done" ? (
          <>
            <CheckIcon aria-hidden className="size-3.5 flex-none" />
            Done
          </>
        ) : (
          <div data-slot="setup-parts" aria-hidden>
            {steps.map(({ kind, is }) => {
              const part = is === "going" ? partOf(kind) : undefined
              return (
                <i key={kind} data-is={is} data-unknown={is === "going" && part === undefined ? "" : undefined}>
                  <b style={part === undefined ? undefined : { transform: `scaleX(${part})` }} />
                </i>
              )
            })}
          </div>
        )}
      </CardLine>
    </TalkCard>
  )
}
