import { Button } from "@veynode/ui"
import { MessageSquarePlusIcon } from "lucide-react"

import { unsent } from "../../../data/unsent"
import { useWritingIn } from "../chat/use-editing"
import { useTalk } from "../use-talk"

/** Puts the file into the chat's composer, and shows that where the bench hides it. */
export function AddToContext({ sessionId, path }: { sessionId: string; path: string }) {
  const writingIn = useWritingIn(sessionId)
  const talk = useTalk()
  return (
    <>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Add to Context"
        title="Add to Context"
        onClick={() => {
          unsent.addFile(writingIn, path)
          talk.show()
        }}
      >
        <MessageSquarePlusIcon />
      </Button>
      {talk.mark}
    </>
  )
}
