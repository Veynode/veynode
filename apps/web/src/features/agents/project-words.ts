import type { ProjectState } from "@veynode/protocol"
import { agoOf } from "@veynode/ui"

import type { Known } from "./project-query"
import type { Standing } from "./project-state"

const several = (count: number, what: string) => `${count} ${what}${count === 1 ? "" : "s"}`
const uncommitted = (changes: number) => `${several(changes, "file")} not committed`

/** What a computer has that is not here: "2 commits, 3 files not committed". */
export const newsIn = ({ changes }: ProjectState, { ahead = 0 }: Standing): string =>
  [ahead > 0 && several(ahead, "commit"), changes > 0 && uncommitted(changes)].filter(Boolean).join(", ")

/** How a project is on a computer, next to the one that is `here`, as people call that within a sentence. */
export function wordsOf(state: ProjectState, { is, ahead = 0, behind = 0 }: Standing, own: ProjectState, here: string) {
  if (is === "same") return `Same as ${here}`
  const { changes, branch } = state
  const facts = [
    ahead > 0 && `${several(ahead, "commit")} ahead`,
    behind > 0 && `${several(behind, "commit")} behind`,
    changes > 0 && uncommitted(changes),
  ].filter(Boolean)
  const at = changes > 0 ? state.changedAt : state.committedAt
  const where = branch === own.branch ? undefined : branch ? `on ${branch}` : "on no branch"
  return [
    facts.join(", ") || (is === "unknown" ? "Cannot be compared" : "Without what is not committed here"),
    // They came from here, or went there from there: who looks for something new finds nothing.
    is === "older" && (ahead > 0 || changes > 0) && "nothing new",
    is !== "older" && at !== undefined && agoOf(at),
    where,
  ]
    .filter(Boolean)
    .join(" · ")
}

/** The one that is compared with: next to the newest, or to the one that has something else. */
export const ownWords = (
  { changes, changedAt }: ProjectState,
  { ahead = 0, behind = 0 }: Pick<Standing, "ahead" | "behind">,
) =>
  [
    [
      ahead > 0 && `${several(ahead, "commit")} ahead`,
      behind > 0 && `${several(behind, "commit")} behind`,
      changes > 0 && uncommitted(changes),
    ]
      .filter(Boolean)
      .join(", ") || "Nothing to commit",
    changes > 0 && changedAt !== undefined && agoOf(changedAt),
  ]
    .filter(Boolean)
    .join(" · ")

export const awayWords = (known: Known | undefined): string =>
  known
    ? `Offline · ${known.changes > 0 ? uncommitted(known.changes) : "nothing to commit"}, ${agoOf(known.at)}`
    : "Offline"
