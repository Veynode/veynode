import { atom } from "jotai"

import { type Place, placeKey } from "../data/nodes"
import type { useAppNavigator } from "../navigation"

/** They came with the keyboard, and what they type next is for the composer there. */
export const writesAtOnceAtom = atom(false)

/** They want to say first in which folder: the choice of one opens where a chat is started. */
export const choosesFolderAtom = atom(false)

/** Leads to where a chat is started, with this agent of that computer chosen. */
export const startWith = (navigator: ReturnType<typeof useAppNavigator>, place: Place, agent: string) =>
  navigator.to("/new", {}, { search: { agent, on: placeKey(place) } })

/** Leads to where a chat is started, in the folder of this one and with its agent. */
export const startLike = (navigator: ReturnType<typeof useAppNavigator>, sessionId: string) =>
  navigator.to("/new", {}, { search: { like: sessionId } })

/** The same for a folder of that computer, with the agent that was started there last. */
export function startIn(navigator: ReturnType<typeof useAppNavigator>, { node }: Place, folder: string): void {
  const here = node.view().sessions.filter(({ cwd, noFolder }) => cwd === folder && !noFolder)
  const like = here.find(({ agent }) => agent !== undefined) ?? here[0]
  if (like) startLike(navigator, like.id)
}

/** The same for any folder of that computer, or for none, as when it was chosen outside of the app. */
export const startAt = (navigator: ReturnType<typeof useAppNavigator>, place: Place, folder: string | undefined) =>
  navigator.to("/new", {}, { search: folder === undefined ? {} : { folder, on: placeKey(place) } })

/** What that is called in the menus of a folder. */
export const NEW_CHAT_HERE = "New chat here"

/** What `startLike` asked for. */
export const likeIn = (search: string): string | null => new URLSearchParams(search).get("like")

type Wanted = { agent?: string | undefined; folder?: string | undefined; on: string }

/** What `startWith` or `startAt` asked for. */
export function wantedIn(search: string): Wanted | undefined {
  const asked = new URLSearchParams(search)
  const [agent, folder, on] = ["agent", "folder", "on"].map((name) => asked.get(name) ?? undefined)
  return on !== undefined && (agent ?? folder) ? { agent, folder, on } : undefined
}
