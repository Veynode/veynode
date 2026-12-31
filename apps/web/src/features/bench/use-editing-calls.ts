import type { Timeline, ToolItem } from "@veynode/chat/log"
import { useState } from "react"

import { editingCalls } from "./chat-edits"

/** The same list for as long as the same is in it: the conversation grows with every word, its edits seldom. */
export function useEditingCalls(all: Timeline): ToolItem[] {
  const calls = editingCalls(all)
  const [kept, setKept] = useState(calls)
  const isSame = kept.length === calls.length && kept.every((call, i) => call === calls[i])
  if (!isSame) setKept(calls)
  return isSame ? kept : calls
}
