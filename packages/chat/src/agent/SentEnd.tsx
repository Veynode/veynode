import { IconSwap, timeOf, useCopy } from "@veynode/ui"
import { CheckIcon, CopyIcon, GitBranchIcon, PencilIcon } from "lucide-react"
import { createContext, use } from "react"

import type { PromptItem } from "./timeline"

/** Both get the entry of the log that the message is. */
export type SentActions = {
  /** Has it changed and sent again, in its place. */
  onEdit?: ((seq: number) => void) | undefined
  /** Begins another chat with what was said before it. */
  onBranch?: ((seq: number) => void) | undefined
}
export const SentActionsContext = createContext<SentActions | null>(null)

/**
 * With a message of the person's: when it was sent, and what can be done with it. With a mouse it is there while the
 * pointer is on the message, beside its last part. For a finger it is not there.
 */
export function SentEnd({ item: { seq, at, text, fixed } }: { item: PromptItem }) {
  const [copied, copy] = useCopy()
  const { onEdit, onBranch } = use(SentActionsContext) ?? {}
  return (
    <div data-slot="sent-end">
      <time dateTime={new Date(at).toISOString()}>{timeOf(at)}</time>
      <span>
        {text && (
          <button type="button" aria-label={copied ? "Copied" : "Copy"} onClick={() => void copy(text)}>
            <IconSwap
              shown={copied ? "done" : "copy"}
              icons={{ copy: <CopyIcon aria-hidden />, done: <CheckIcon aria-hidden /> }}
            />
          </button>
        )}
        {onBranch && !fixed && (
          <button
            type="button"
            aria-label="New chat from here"
            title="New chat from here"
            onClick={() => onBranch(seq)}
          >
            <GitBranchIcon aria-hidden />
          </button>
        )}
        {onEdit && !fixed && (
          <button type="button" aria-label="Edit" title="Edit" onClick={() => onEdit(seq)}>
            <PencilIcon aria-hidden />
          </button>
        )}
      </span>
    </div>
  )
}
