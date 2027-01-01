import { IconSwap, useCopy, timeOf } from "@veynode/ui"
import { CheckIcon, CopyIcon } from "lucide-react"
import { useState } from "react"

import type { TextItem } from "./timeline"

type TurnEndProps = {
  /** What the agent said last in the turn. Undefined while it goes on. */
  words: TextItem[] | undefined
  /** When it ended, if anybody knows. */
  at?: number | undefined
  /** It is seen without a pointer over it. */
  latest?: boolean | undefined
  /** It came with the row it is under, and nobody has seen it yet: `onSeen` is called when it is there. */
  isNew?: boolean | undefined
  onSeen?: (() => void) | undefined
}

/**
 * Under the last words of a turn that is over: a button that copies them as they were written, in Markdown, and when
 * that was. Its room is there also while it is not seen. It fades in for one who saw the turn end.
 */
export function TurnEnd({ words, at, latest, isNew = false, onSeen }: TurnEndProps) {
  const [copied, copy] = useCopy()
  // Until it has: shown again from under another page, it would do it again.
  const [comes, setComes] = useState(words === undefined || isNew)
  if (!words) return null
  return (
    <div
      data-slot="turn-end"
      data-latest={latest ? "" : undefined}
      data-later={comes ? "end" : undefined}
      onAnimationEnd={() => {
        setComes(false)
        onSeen?.()
      }}
    >
      <button
        type="button"
        aria-label={copied ? "Copied" : "Copy the answer"}
        onClick={() => void copy(words.map(({ text }) => text.trim()).join("\n\n"))}
      >
        <IconSwap
          shown={copied ? "done" : "copy"}
          icons={{ copy: <CopyIcon aria-hidden />, done: <CheckIcon aria-hidden /> }}
        />
      </button>
      {at !== undefined && (
        <time data-turn-time="" dateTime={new Date(at).toISOString()}>
          {timeOf(at)}
        </time>
      )}
    </div>
  )
}
