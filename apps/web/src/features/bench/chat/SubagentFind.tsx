import type { Timeline, TimelineItem } from "@veynode/chat/log"
import { folded, wordsIn } from "@veynode/protocol/search"
import { DRAWN_AHEAD } from "@veynode/virtual-list"
import { type RefObject, useEffect, useRef, useState } from "react"

import { FindBar } from "../../../shell/FindBar"
import { markWords } from "../../../shell/marks"
import { stepFrom } from "./find-steps"

const ROWS = `[data-row]:not(${DRAWN_AHEAD})`

const textOf = (item: TimelineItem): string => {
  if (item.kind === "prompt" || item.kind === "text" || item.kind === "thought") return item.text
  if (item.kind !== "tool") return ""
  const content = item.content.flatMap((one) =>
    one.type === "content" && one.content.type === "text" ? [one.content.text] : [],
  )
  return [item.title, item.purpose, item.command, item.output, ...content].join("\n")
}

/**
 * The bar over the talk of a subagent's tab, which no computer can search: it looks through what is here, and has the
 * parts before read, one after the other, while the person looks for something.
 */
export function SubagentFind({
  box,
  timeline,
  onEarlier,
  onShow,
  onClose,
  asked,
}: {
  box: RefObject<HTMLElement | null>
  timeline: Timeline
  /** Reads the part before. Each part gives another `timeline`. */
  onEarlier: () => void
  onShow: (shown: { id: string }) => void
  onClose: () => void
  asked: number
}) {
  const [text, setText] = useState("")
  const words = wordsIn(text)
  const found = words.length
    ? timeline.items.filter((item) => {
        const said = folded(textOf(item))
        return words.every((word) => said.includes(word))
      })
    : []
  const [now, setNow] = useState<string>()
  // The newest one, until the person has stepped from it.
  const at = found.findIndex((item) => item.id === now)
  const shown = at < 0 ? found.length - 1 : at
  const current = found[shown]?.id

  const looks = words.length > 0 && timeline.earlier !== undefined
  useEffect(() => {
    if (looks) onEarlier()
  }, [looks, timeline, onEarlier])

  const marking = useRef<ReturnType<typeof markWords>>(undefined)
  const marked = words.join(" ")
  const currentRow = useRef<string>(undefined)
  currentRow.current = current
  useEffect(() => {
    if (!box.current) return
    const isNow = (row: Element) => row.getAttribute("data-row") === currentRow.current
    const marks = markWords(box.current, ROWS, wordsIn(marked), isNow)
    marking.current = marks
    return () => marks.stop()
  }, [box, marked])
  useEffect(() => {
    marking.current?.renew()
    if (current !== undefined) onShow({ id: current })
  }, [current, marked, onShow])

  return (
    <FindBar
      label="Find in subagent"
      text={text}
      onText={(value) => {
        setText(value)
        setNow(undefined)
      }}
      found={words.length ? { count: found.length, at: shown + 1, more: looks } : undefined}
      onStep={(by) => found.length && setNow(found[stepFrom(found.length, shown, by)]!.id)}
      onClose={onClose}
      asked={asked}
    />
  )
}
