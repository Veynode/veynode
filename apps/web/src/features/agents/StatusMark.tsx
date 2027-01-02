import { TraceSpark } from "@veynode/ui"

import type { Mark } from "./folders"

export const markWords: Record<Mark, string> = {
  running: "Working",
  waiting: "Waiting for you",
  done: "Done, not opened yet",
}

/**
 * What a session does now, or that it was done unseen, as a mark beside its title. Without one its place is kept. One
 * that works has the star its agent has in the chat: a spinner would say that something loads.
 */
export function StatusMark({ mark }: { mark: Mark | undefined }) {
  const look = "grid size-4 flex-none place-items-center"
  if (!mark) return <span className={look} />
  return (
    <span className={look} role="img" aria-label={markWords[mark]} data-status={mark}>
      {mark === "running" ? <TraceSpark calm /> : <span data-state-dot={mark} />}
    </span>
  )
}
