import { toast } from "@veynode/ui"

import { Disconnected } from "../../data/link"
import { tell } from "../../shell/tell"
import type { Closing, Ending } from "./close-tabs"

/** The node has a closed tab for a minute. Under the pointer the toast would stay for longer than that. */
const KEPT_MS = 55_000

type Undoable = { all: Closing[]; names: string; until: number; onBack: (() => void) | undefined; late: Timer }
type Timer = ReturnType<typeof setTimeout>

const TOAST = "closed-tabs"
/** What the toast that is there brings back. A second one would lie over what is closed next. */
let undoable: Undoable | undefined

/** Says what was closed, and brings it back if the person wants it. What it gives takes that away again. */
export function offerUndo(
  first: Ending,
  closed: Closing[],
  ending: Ending[],
  onBack: (() => void) | undefined,
): () => void {
  const before = undoable
  clearTimeout(before?.late)
  const all = [...(before?.all ?? []), ...closed]
  const names = [before?.names, ...ending.map(({ name }) => name)].filter((name) => name !== undefined).join(", ")
  // The first of them is gone first.
  const until = before?.until ?? Date.now() + KEPT_MS
  const count = all.reduce((sum, { tabs }) => sum + tabs.length, 0)
  const title = count === 1 ? first.title : `${count} tabs closed`
  const now: Undoable = {
    all,
    names,
    until,
    // Where they were before all that.
    onBack: before?.onBack ?? onBack,
    late: setTimeout(() => takeAway(), until - Date.now()),
  }
  undoable = now
  const takeAway = toast.undo(
    title,
    () => void reopen(all, until).then(now.onBack, tell),
    () => {
      clearTimeout(now.late)
      undoable = undefined
    },
    {
      sticker: first.sticker,
      // One that has no name of its own is said already.
      detail: title === `${names} closed` ? undefined : names,
      known: TOAST,
    },
  )
  return takeAway
}

async function reopen(all: Closing[], until: number): Promise<void> {
  const isAway = all.some(({ place }) => place.node.view().status !== "online")
  const arrived = isAway
    ? toast.busy("Waiting for the connection", { sticker: "laptop", detail: "The tab comes back with it" })
    : undefined
  try {
    await Promise.all(
      all.map(async ({ place, sessionId, tabs }) => {
        for (const { id } of tabs)
          await place.node.reopenTab(sessionId, id, until).catch((error: Error) => {
            throw error instanceof Disconnected
              ? new Disconnected(`Not brought back. ${place.name} was not connected in time`)
              : error
          })
      }),
    )
  } finally {
    arrived?.()
  }
}
