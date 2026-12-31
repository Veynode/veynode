import { type KeyboardEvent, useDeferredValue, useState } from "react"
import { flushSync } from "react-dom"

/** Typing can overtake a render. Before an arrow or Enter reaches the field's handler,
 * bring the choices up to date so it cannot take a result for the previous words. */
export function useListQuery(value: string) {
  const deferred = useDeferredValue(value)
  const [urgent, setUrgent] = useState<string>()
  if (urgent !== undefined && urgent !== value) setUrgent(undefined)
  const query = value === "" || urgent === value ? value : deferred
  const onKeyDownCapture = (event: KeyboardEvent<HTMLInputElement>) => {
    if (query === value || event.nativeEvent.isComposing || event.keyCode === 229) return
    if (event.key === "ArrowDown" || event.key === "ArrowUp" || event.key === "Enter") flushSync(() => setUrgent(value))
  }
  return { query, onKeyDownCapture }
}
