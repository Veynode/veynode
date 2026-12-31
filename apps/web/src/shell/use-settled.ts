import { useEffect, useState } from "react"

/** Until the person has stopped typing. */
const TYPING_MS = 150

/** Words that are asked for: `text` as it is once the person has stopped typing, and at once when nothing is left. */
export function useSettled(text: string): string {
  const [settled, setSettled] = useState(text)
  useEffect(() => {
    const timer = setTimeout(() => setSettled(text), text ? TYPING_MS : 0)
    return () => clearTimeout(timer)
  }, [text])
  return settled
}
