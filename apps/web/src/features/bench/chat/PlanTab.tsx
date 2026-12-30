import { PermissionCard, planTextOf } from "@veynode/chat"
import type { Session } from "@veynode/protocol"
import { MessageResponse } from "@veynode/ui/markdown"

import { usePlace } from "../../../data/node"
import { useOfSession } from "../../../data/use-session"
import { tell } from "../../../shell/tell"
import { Empty } from "../../../shell/Page"
import { useTalk } from "../use-talk"

/** The newest plan of the chat. While the agent asks to go ahead with it, its answers are under it. */
export function PlanTab({ session: { id } }: { session: Session }) {
  const { node } = usePlace(id)
  const talk = useTalk()
  const item = useOfSession(id, ({ timeline }) =>
    timeline.items.findLast((item) => item.kind === "tool" && item.toolKind === "switch_mode"),
  )
  if (item?.kind !== "tool") return <Empty title="No plan yet" />
  const { ask } = item
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {talk.mark}
      <div className="min-h-0 flex-1 overflow-y-auto">
        <article className="mx-auto max-w-3xl px-5 py-4 wrap-break-word">
          <MessageResponse>{planTextOf(item)}</MessageResponse>
        </article>
      </div>
      {ask && ask.answer === undefined && (
        // Beside the chat the question is there already. Where the plan covers it, it is here too.
        <div className="mx-auto w-full max-w-3xl p-3 @min-[720px]/sheet:hidden">
          <PermissionCard
            ask={ask}
            kind={item.toolKind}
            onAnswer={(answer) => {
              void node.request("session/answer", { sessionId: id, requestId: ask.requestId, answer }).catch(tell)
              // Only the chat says what comes of it.
              talk.show()
            }}
          />
        </div>
      )}
    </div>
  )
}
