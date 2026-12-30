import { Link } from "@veynode/navigation/react"
import { Button } from "@veynode/ui"

import type { Row } from "../../data/row-of"
import { useAppNavigator } from "../../navigation"

/**
 * To what a chat waits for, where there is room for one button. A command is seen whole first, in a dialog: nobody says
 * yes to what they do not see. `to`: the address of the chat, where anything else is answered. `isAway`: nobody would
 * hear the answer now.
 */
export function AnswerButton({ session, to, isAway }: { session: Row; to: string; isAway?: boolean }) {
  const navigator = useAppNavigator()
  const { id, speaks = id, title, asking } = session
  if (asking?.command)
    return (
      <Button
        size="sm"
        disabled={isAway}
        aria-label={`Review: ${title}`}
        onClick={() => navigator.openOverlay("answer", { param: speaks })}
      >
        Review
      </Button>
    )
  return (
    <Button size="sm" aria-label={`Answer: ${title}`} nativeButton={false} render={<Link to={to} />}>
      Answer
    </Button>
  )
}
