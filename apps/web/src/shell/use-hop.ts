import { hop } from "@veynode/ui"
import { useEffect, useRef } from "react"

/**
 * For an icon that hops when there is one more of what it stands for, such as chats of a row that wait for the person.
 * `count`: how many there are, or undefined while it does not tell. What was there when it began to tell is no news.
 */
export function useHop(count: number | undefined) {
  const icon = useRef<HTMLSpanElement>(null)
  const last = useRef(count)
  useEffect(() => {
    const before = last.current
    last.current = count
    if (icon.current && before !== undefined && count !== undefined && count > before) hop(icon.current)
  }, [count])
  return icon
}
