import type { Session } from "@veynode/protocol"
import { Link } from "@veynode/navigation/react"
import { Button, whenOf } from "@veynode/ui"
import { CheckIcon } from "lucide-react"
import { useLayoutEffect, useRef, useState } from "react"

import { nodes } from "../../../data/node"
import { AnswerButton } from "../../agents/AnswerButton"
import { SessionIcon } from "../../agents/SessionIcon"
import { StatusMark } from "../../agents/StatusMark"
import { doingOf, markOf } from "../../agents/folders"
import { useSessionWhere } from "../../agents/folder-name"
import { useSessionLink } from "../../agents/session-link"
import { useAnswer, useAnswered } from "../../agents/use-answer"

/**
 * A chat that needs the person: a row that is as high whatever it does, with a place for each part. So nothing around it
 * moves. All of it leads to the chat.
 */
export function WaitingChat({ session }: { session: Session }) {
  const to = useSessionLink()(session)
  const answered = useAnswered(session)
  const { id, agent, title, asking, said, failed, updatedAt } = session
  const status = doingOf(session)
  const mark = markOf(session)
  const waits = status === "waiting"
  const hasFailed = status === "idle" && failed === true
  const { ref, isCut } = useCut(asking?.text)
  const where = useSessionWhere(session)
  const words = waits ? asking?.text : said
  return (
    <li data-slot="waiting-chat">
      <span data-part="icon">
        <SessionIcon session={session} size={24} />
      </span>
      <Link
        to={to}
        prepare={agent !== undefined}
        data-part="title"
        onPointerDown={() => void nodes.of(id).node.readAhead(id)}
      >
        {title}
      </Link>
      <span data-part="where">{where}</span>
      <span ref={ref} data-part="words" data-command={(waits && asking?.command !== undefined) || undefined}>
        {words}
      </span>
      {waits ? (
        <Answers session={session} isCut={isCut} to={to} />
      ) : (
        <span data-part="state">
          {answered && !hasFailed ? (
            <>
              <CheckIcon />
              {answered.isAllowed ? "Allowed" : "Denied"}
            </>
          ) : (
            <>
              {mark && !hasFailed && <StatusMark mark={mark} />}
              {status === "idle" && `${hasFailed ? "Failed · " : ""}${whenOf(updatedAt)}`}
            </>
          )}
        </span>
      )}
    </li>
  )
}

/** `isCut`: the question cannot be read to its end here. */
function Answers({ session, isCut, to }: { session: Session; isCut: boolean; to: string }) {
  const { give, isGiven } = useAnswer(session)
  const { title, asking } = session
  const button = (name: string, isAllowed: boolean) => (
    <Button
      size="sm"
      variant={isAllowed ? "default" : "ghost"}
      aria-label={`${name}: ${title}`}
      disabled={isGiven}
      onClick={(press) => give(press, isAllowed)}
    >
      {name}
    </Button>
  )
  return (
    <span data-part="answers">
      {!asking?.command || isCut ? (
        <AnswerButton session={session} to={to} />
      ) : (
        <>
          {button("Deny", false)}
          {button("Allow", true)}
        </>
      )}
    </span>
  )
}

/** Whether its element has no room for all of the text. */
function useCut(text: string | undefined) {
  const ref = useRef<HTMLSpanElement>(null)
  const [isCut, setCut] = useState(true)
  useLayoutEffect(() => {
    const element = ref.current
    if (!element || text === undefined) return
    const look = () =>
      setCut(element.scrollWidth > element.clientWidth || element.scrollHeight > element.clientHeight + 1)
    look()
    const watch = new ResizeObserver(look)
    watch.observe(element)
    return () => watch.disconnect()
  }, [text])
  return { ref, isCut }
}
