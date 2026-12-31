import { NOT_SENT, putBack, type SentActions } from "@veynode/chat"
import {
  RESTORE_FILES_SINCE,
  type Results,
  EDIT_STOPS_SINCE,
  EDITS_SINCE,
  isFullChat,
  type PromptContent,
  type Session,
} from "@veynode/protocol"
import { atom, getDefaultStore, useAtomValue } from "jotai"
import { type RefObject, useCallback, useMemo } from "react"

import { usePlace } from "../../../data/node"
import { editOf, unsent } from "../../../data/unsent"
import { sessionPages, useAppNavigator } from "../../../navigation"
import { tell } from "../../../shell/tell"
import { backToComposer } from "./finding"

/** The message of each chat that is being changed, by its entry in the log. The page of a chat may go meanwhile. */
export const editingAtom = atom<ReadonlyMap<string, number>>(new Map())

/** A changed message that waits for the person's yes, before stopping background work or restoring files. */
export const stoppingAtom = atom<{
  sessionId: string
  seq: number
  prompt: PromptContent[]
  titles: string[]
  preview: Results["session/restore_preview"]
} | null>(null)

/** The message of that chat is not being changed any more, and what was in the composer for it goes. */
export function endEditing(sessionId: string, seq?: number): void {
  unsent.drop(editOf(sessionId))
  getDefaultStore().set(editingAtom, (now) => {
    const next = new Map(now)
    if (seq === undefined) next.delete(sessionId)
    else next.set(sessionId, seq)
    return next
  })
}

/** Where what is in the composer of a chat is kept: a message that is being changed has a place of its own. */
export const writingInOf = (sessionId: string): string =>
  getDefaultStore().get(editingAtom).has(sessionId) ? editOf(sessionId) : sessionId

/** The same, drawn again when editing begins or ends. */
export const useWritingIn = (sessionId: string): string =>
  useAtomValue(editingAtom).has(sessionId) ? editOf(sessionId) : sessionId

/** Changes a message that was sent, in the composer, and begins other chats from one. */
export function useEditing(session: Session, composer: RefObject<HTMLElement | null>) {
  const { id: sessionId, status } = session
  const navigator = useAppNavigator()
  const { node: there, view } = usePlace(sessionId)
  const editing = useAtomValue(editingAtom).get(sessionId)
  const can = view.status === "online" && view.protocol >= EDITS_SINCE && isFullChat(session)
  const rests = status === "idle"

  const set = useCallback((seq: number | undefined) => endEditing(sessionId, seq), [sessionId])
  const onEdit = useCallback(
    async (seq: number) => {
      backToComposer(sessionId)
      set(seq)
      // In the press itself, or a phone does not bring its keyboard.
      composer.current?.querySelector("textarea")?.focus()
      try {
        const prompt = await there.request("session/sent", { sessionId, seq })
        unsent.change(editOf(sessionId), (now) => putBack(now, [prompt]))
      } catch (error) {
        set(undefined)
        tell(error as Error)
      }
    },
    [there, sessionId, set, composer],
  )
  const onBranch = useCallback(
    async (seq: number) => {
      try {
        const { session, prompt } = await there.request("session/branch", { sessionId, seq })
        unsent.change(session.id, (now) => putBack(now, [prompt]))
        navigator.to(sessionPages.session, { sessionId: session.id })
      } catch (error) {
        tell(error as Error)
      }
    },
    [there, sessionId, navigator],
  )
  const sent = useMemo<SentActions | undefined>(
    () =>
      can
        ? { onEdit: rests ? (seq) => void onEdit(seq) : undefined, onBranch: (seq) => void onBranch(seq) }
        : undefined,
    [can, rests, onEdit, onBranch],
  )
  return {
    sent,
    editing,
    onSend: async (seq: number, prompt: PromptContent[]) => {
      if (view.protocol >= EDIT_STOPS_SINCE) {
        const [titles, preview] = await Promise.all([
          there.request("session/edit_stops", { sessionId, seq }),
          view.protocol >= RESTORE_FILES_SINCE ? there.request("session/restore_preview", { sessionId, seq }) : null,
        ])
        if (titles.length > 0 || preview) {
          getDefaultStore().set(stoppingAtom, { sessionId, seq, prompt, titles, preview })
          navigator.openOverlay("edit-stops", { param: sessionId })
          // It stays in the composer: the dialog sends it, or nothing does.
          throw NOT_SENT
        }
      }
      await there.edit(sessionId, seq, prompt)
      set(undefined)
    },
    onCancel: () => set(undefined),
  }
}
