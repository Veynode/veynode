import { Button } from "@veynode/ui"
import type { ComponentProps } from "react"

import { say } from "./store"
import { useRun } from "./use-run"

type ResolveWithAgentProps = Pick<ComponentProps<typeof Button>, "variant" | "size" | "className"> & {
  /** What stopped at the conflicts, such as "Merging a into b". */
  stopped?: string
}

/** It resolves and stages, and no more: the person sees each file as a diff then, and goes on or aborts. */
const wordsOf = (stopped: string | undefined) =>
  `${stopped ? `${stopped} stopped at conflicts` : "There are conflicts in Git"}. Please resolve them.

- Look at why each side made its change, and keep what both meant. Ask me where they contradict each other.
- Check that it still works.
- Then mark only these files as resolved with \`git add\`. Do not commit, continue or abort: I look at it in Git first.`

/** Asks the agent of this chat to resolve what is in conflict. */
export function ResolveWithAgent({ stopped, ...look }: ResolveWithAgentProps) {
  const [busy, run] = useRun()
  return (
    <Button type="button" {...look} busy={busy} onClick={() => run(say(wordsOf(stopped)))}>
      Resolve with AI
    </Button>
  )
}
