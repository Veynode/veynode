import { type LeftOut, linesChanged } from "@veynode/protocol"
import { useMemo } from "react"

/** Null: the file is new, or was deleted. */
type Counted = { oldText: string | null; newText: string | null; leftOut?: LeftOut | undefined }

/** The lines that were added and removed, in all the files together. */
export function Counts({ edits }: { edits: Counted[] }) {
  const { additions, deletions } = useMemo(() => {
    let additions = 0
    let deletions = 0
    for (const { oldText, newText, leftOut } of edits) {
      const { added, removed } = leftOut ?? linesChanged(oldText, newText)
      additions += added
      deletions += removed
    }
    return { additions, deletions }
  }, [edits])
  if (additions + deletions === 0) return null
  return (
    <span data-slot="file-diff-counts">
      {additions > 0 && <span data-add="">+{additions}</span>}
      {deletions > 0 && <span data-del="">−{deletions}</span>}
    </span>
  )
}
