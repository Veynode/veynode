import type { Timeline, ToolItem } from "@veynode/chat/log"
import { useRef } from "react"

import { editingCalls } from "./chat-edits"

/** The same list for as long as the same is in it: the conversation grows with every word, its edits seldom. */
export function useEditingCalls(all: Timeline): ToolItem[] {
  const calls = editingCalls(all)
  const kept = useRef(calls)
  if (kept.current.length !== calls.length || kept.current.some((call, i) => call !== calls[i])) kept.current = calls
  return kept.current
}
