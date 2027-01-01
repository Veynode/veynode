import { AgentTranscript, type AgentTranscriptProps } from "@veynode/chat"
import { usePage, usePageAhead } from "@veynode/navigation/react"
import type { FileLink } from "@veynode/protocol"
import { lacksDiagrams, lacksMath, useDiagramWait, useMathWait } from "@veynode/ui/markdown"
import { useEffect, useState } from "react"

import { followLinks } from "../follow-links"
import { TalkSkeleton } from "./TalkSkeleton"

/** One was drawn since the browser's page was loaded: the next ones are there within a frame or two. */
let drawnBefore = false

/** A chat that was just started is on the screen already, and its page has to be whole at once (agents/start-transition.ts). */
const isStarting = () => "taken" in document.documentElement.dataset

/** Once there is a frame with what is on the page now. What comes after it no longer holds it up. */
function afterFrame(then: () => void): () => void {
  let after = 0
  const frame = requestAnimationFrame(() => {
    after = window.setTimeout(then)
  })
  return () => {
    cancelAnimationFrame(frame)
    clearTimeout(after)
  }
}

const answersOf = ({ items }: AgentTranscriptProps["timeline"]) =>
  items.flatMap((item) => (item.kind === "text" ? [item.text] : []))

/**
 * The transcript of a session. The first one takes a while to draw, so the page is shown before it, with a skeleton
 * in its place; so is any other whose log is not here yet. One that comes as the page is about to slide in lets it set
 * off first: from then on the browser moves the page by itself, whatever is drawn. One with formulas or diagrams in it
 * waits for them to be drawn.
 *
 * A page that is built out of sight, while its link is pressed, gets its room first and the transcript a frame later: both
 * at once is one long task. When the click comes before that, the transcript comes with it, and the room is never seen empty.
 */
export function Talk({
  readable,
  onFile,
  ...transcript
}: AgentTranscriptProps & {
  /** Its timeline is here. */
  readable: boolean
  /** A link to a file was pressed. */
  onFile: (file: FileLink) => void
}) {
  const [painted, setPainted] = useState(() => drawnBefore || isStarting())
  const { active } = usePage()
  /** The page has set off. One that is still built out of sight, while its link is pressed, does not wait for that. */
  const [off, setOff] = useState(false)
  const ahead = usePageAhead()
  const [roomFirst, setRoomFirst] = useState(ahead)
  const { timeline } = transcript
  const [begun, setBegun] = useState(
    () => readable && painted && !lacksMath(answersOf(timeline)) && !lacksDiagrams(answersOf(timeline)),
  )
  const waitsForMath = useMathWait(!begun && readable && lacksMath(answersOf(timeline)))
  const waitsForDiagrams = useDiagramWait(!begun && readable ? answersOf(timeline) : [])
  if (!begun && readable && painted && (off || !active) && !waitsForMath && !waitsForDiagrams) setBegun(true)
  const drawn = readable && begun
  const [waited] = useState(!drawn)
  useEffect(() => {
    if (drawn) drawnBefore = true
  }, [drawn])
  useEffect(() => (painted ? undefined : afterFrame(() => setPainted(true))), [painted])
  useEffect(() => (active ? afterFrame(() => setOff(true)) : undefined), [active])
  useEffect(() => (roomFirst ? afterFrame(() => setRoomFirst(false)) : undefined), [roomFirst])
  if (!drawn) return <TalkSkeleton />
  if (roomFirst && ahead) return <div className="min-h-0 flex-1" />
  return (
    <div
      className={`flex min-h-0 flex-1 flex-col ${waited ? "transition-opacity duration-(--dur-tint) starting:opacity-0" : ""}`}
      {...followLinks(onFile)}
    >
      <AgentTranscript {...transcript} />
    </div>
  )
}
