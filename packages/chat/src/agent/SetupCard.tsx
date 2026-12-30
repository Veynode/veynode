import type { Setup } from "@veynode/protocol"
import { Button, type StickerColor, type StickerKind } from "@veynode/ui"
import { createContext, use, useState } from "react"

import { spent } from "../parts/Elapsed"
import { StateMark } from "../parts/StateMark"
import { TalkCard, TalkCardFoot } from "../parts/TalkCard"
import { bytesInWords, setupInWords, type SetupWay } from "./setup-words"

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

/** How the project of a chat comes to its computer: each step, and what the person can do when one fails. */
export function SetupCard({ setup, agent }: { setup: Setup; agent: string }) {
  const { computer, sticker, color, onDo } = use(SetsUpContext)
  const [asking, setAsking] = useState(false)
  const { title, detail, about, failed, steps, ways } = setupInWords(setup, computer, agent)
  const { arrived, bytes } = setup
  return (
    <TalkCard
      sticker={about === "project" ? "folder" : sticker}
      color={about === "project" ? undefined : color}
      failed={failed}
      title={title}
      detail={detail}
    >
      {steps && (
        <ul data-slot="setup-steps">
          {steps.map(({ kind, is, name, says, end }) => (
            <li key={kind} data-is={is}>
              <StateMark state={MARKS[is]} />
              <div>
                {name}
                {kind === "project" && is !== "done" && arrived !== undefined && bytes !== undefined && bytes > 0 && (
                  <progress aria-label={name} max={bytes} value={Math.min(arrived, bytes)} />
                )}
                {says && <small>{says}</small>}
              </div>
              {end && <span>{end}</span>}
            </li>
          ))}
        </ul>
      )}
      <TalkCardFoot>
        {ways.map(({ to, name, isMain }) => (
          <Button
            key={to}
            data-wide=""
            data-way-on={isMain ? "" : undefined}
            variant="ghost"
            size="lg"
            disabled={asking || !onDo}
            onClick={() => {
              setAsking(true)
              void onDo?.(to).finally(() => setAsking(false))
            }}
          >
            {name}
          </Button>
        ))}
      </TalkCardFoot>
    </TalkCard>
  )
}

/** What the talk keeps of it. */
export function SetupDone({ setup }: { setup: Setup }) {
  const { project, from, to, bytes, startedAt, endedAt, left, steps } = setup
  const { computer } = use(SetsUpContext)
  const skipped = steps.some(({ kind, is }) => kind === "install" && is === "skipped") && "without dependencies"
  const facts = [
    `From ${from}`,
    bytes !== undefined && bytesInWords(bytes),
    endedAt !== undefined && spent(Math.max(1, Math.round((endedAt - startedAt) / 1000))),
    skipped,
  ]
  return (
    <TalkCard
      sticker="folder"
      failed={false}
      title={`${project} is ready on ${to ?? computer}`}
      detail={
        <>
          {facts.filter(Boolean).join(" · ")}
          {left && left.length > 0 && <span className="block">Did not come along: {left.join(", ")}</span>}
        </>
      }
    />
  )
}
