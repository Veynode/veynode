import type { ProjectCompared, ProjectState } from "@veynode/protocol"

/** How a project is on one computer, and what that one says of each of the others, by their keys. */
export type Seen = { state: ProjectState; to: Record<string, ProjectCompared> }

/**
 * How the work there is to the work here. `newer`: it has all that is here, and more. `older`: nothing there is new.
 * `both`: each has something that the other has not. `ahead`: so many commits there are not here, and `behind` the other
 * way round.
 */
export type Standing = {
  is: "same" | "newer" | "older" | "both" | "unknown"
  ahead?: number | undefined
  behind?: number | undefined
}

/**
 * By commits and content, never by a clock. `ofHere`: what the computer here says of the one there. `ofThere`: the other
 * way round. A chat that moved leaves its changes behind: these are not new where it went, nor does one who goes on there
 * lose any.
 */
export function standingOf(
  here: ProjectState,
  there: ProjectState,
  ofHere: ProjectCompared = {},
  ofThere: ProjectCompared = {},
): Standing {
  if (here.tree !== undefined && here.tree === there.tree) return { is: "same" }
  // Who knows the last commit of the other one can say both.
  const ahead = ofThere.ahead ?? ofHere.behind
  const behind = ofThere.behind ?? ofHere.ahead
  if (ahead === undefined || behind === undefined) return { is: "unknown", ahead, behind }
  const isOnlyAnotherBranch = there.changes === 0 && ofHere.onBranch === true && there.branch !== here.branch
  const isNewThere = !ofHere.had && !isOnlyAnotherBranch && (ahead > 0 || there.changes > 0)
  const isNewHere = ofThere.had !== "folder" && (behind > 0 || here.changes > 0)
  const counts = { ahead, behind }
  if (!isNewThere) return { is: "older", ...counts }
  if (isNewHere) return { is: "both", ...counts }
  // Nobody could look into its changes: they may be here too.
  return { is: there.changes > 0 && there.tree === undefined ? "unknown" : "newer", ...counts }
}

const standingIn = (all: Record<string, Seen>, here: string, there: string): Standing =>
  standingOf(all[here]!.state, all[there]!.state, all[here]!.to[there], all[there]!.to[here])

/** The standing of all others. */
export const standingsTo = (all: Record<string, Seen>, here: string): Record<string, Standing> =>
  Object.fromEntries(
    Object.keys(all).flatMap((there) => (there === here ? [] : [[there, standingIn(all, here, there)]])),
  )

/**
 * The computer with the newest work, if that is newer than what is here. Several: each of them has something that is not
 * here, and none has all of it.
 */
export function newestFor(all: Record<string, Seen>, here: string): string[] {
  const newer = Object.entries(standingsTo(all, here)).flatMap(([there, { is }]) => (is === "newer" ? [there] : []))
  const hasAll = (one: string) =>
    newer.every((other) => other === one || ["same", "older"].includes(standingIn(all, one, other).is))
  const best = newer.filter(hasAll)
  // Of two that have the same, one with a chat to go on with.
  const newest = best.find((one) => all[one]!.state.chat !== undefined) ?? best[0]
  return newest === undefined ? newer : [newest]
}
