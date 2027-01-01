import { keepPreviousData, type Query, queryOptions } from "@tanstack/react-query"
import {
  emptyTimeline,
  extend,
  hasSteps,
  precede,
  type Timeline,
  type ToolItem,
  type Whole,
  wholeOf,
} from "@veynode/chat/log"
import { usePage } from "@veynode/navigation/react"
import type { FileContent, FileListing, Params, Session } from "@veynode/protocol"

import { nodes } from "../../data/node"
import { type Place, placeKey } from "../../data/nodes"
import { grow, type Kept } from "./chat/subagent-talk"

/** After a failure, such as a folder that went. */
const AGAIN_MS = 3000

/**
 * Has a query asked again after each answer, while its page is in front. That is seldom: asked for news of the version
 * it knows, the node answers when there is some, or after a while.
 */
export function useFollowed() {
  const { active } = usePage()
  const refetchInterval = ({ state }: Pick<Query, "state">) =>
    !active || state.fetchStatus !== "idle" ? false : state.status === "error" ? AGAIN_MS : 1
  return { refetchInterval }
}

/** What fills the context of a session's agent now. It works that out, so it is only asked when someone looks. */
export const contextQuery = ({ id: sessionId, agent }: Session) =>
  queryOptions({
    queryKey: ["context", sessionId, agent],
    queryFn: () => nodes.of(sessionId).node.request("session/context", { sessionId }),
    enabled: false,
  })

/** As sharp as a screen needs it for a picture in an answer, which is as wide as the text and as high as it is. */
const COPY = { width: 1440, height: 8000 }

/** A file on the disk of the chat's computer. Asked again, it is sent once it has changed. */
export const fileQuery = (sessionId: string, path: string, which: "copy" | "whole" = "whole") =>
  queryOptions({
    queryKey: ["file", sessionId, path, which],
    queryFn: async ({ client, queryKey }): Promise<FileContent> => {
      const before = client.getQueryData<FileContent>(queryKey)
      const now = await nodes.of(sessionId).node.request("file/read", {
        sessionId,
        path,
        known: before?.version,
        ...(which === "copy" && { within: COPY }),
      })
      return now ?? before!
    },
  })

/** What is in some folders of the chat's folder (see `file/list`). Asked again, it is sent once it has changed. */
export const listingQuery = (sessionId: string, folders: string[], node = nodes.of(sessionId).node) =>
  queryOptions({
    queryKey: ["files", sessionId, folders],
    queryFn: async ({ client, queryKey }): Promise<FileListing> => {
      const before = client.getQueryData<FileListing>(queryKey)
      const known = before?.version
      return (await node.request("file/list", { sessionId, folders, known })) ?? before!
    },
  })

/**
 * The apps of a computer. Asked again when a composer comes, as some are installed meanwhile, but at most once a minute:
 * each time the computer starts a program that looks through all of them.
 */
export const appsQuery = (place: Place) =>
  queryOptions({
    queryKey: ["apps", placeKey(place)],
    queryFn: () => place.node.request("desktop/apps", {}),
    staleTime: 60_000,
  })

/** As an address for an `<img>`. Null: it has none. */
export const appIconQuery = (place: Place, id: string) =>
  queryOptions({
    queryKey: ["app-icon", placeKey(place), id],
    queryFn: async () => {
      const png = await place.node.request("desktop/app_icon", { id })
      return png === null ? null : `data:image/png;base64,${png}`
    },
    staleTime: Number.POSITIVE_INFINITY,
  })

/** `node`: for a chat to be, which is in no list yet. */
export const foundQuery = (sessionId: string, text: string, node = nodes.of(sessionId).node) =>
  queryOptions({
    queryKey: ["found", sessionId, text],
    queryFn: () => node.request("file/find", { sessionId, text }),
  })

/** Of what is before the part of a chat that the page has only what is about one thing (see `useAll`). */
export const pickQuery = (
  sessionId: string,
  { earlier, cut, missing }: Timeline,
  what: Params<"session/pick">["what"],
) =>
  queryOptions({
    // Of one whose end is left out too it is about all of the chat, and asked for again when more of that is.
    queryKey: ["pick", sessionId, what, cut ? `all ${missing}` : earlier?.seq],
    queryFn: async () => {
      const before = cut ? Number.MAX_SAFE_INTEGER : earlier!.seq
      return extend(emptyTimeline, await nodes.of(sessionId).node.request("session/pick", { sessionId, before, what }))
    },
    // The log before that stays as it is.
    staleTime: Number.POSITIVE_INFINITY,
    ...(cut && { gcTime: 0 }),
  })

/** A chat back to where a line of steps is, for its dialog: the page has only the last part of a long one. */
export const backToQuery = (sessionId: string, timeline: Timeline, line: string) =>
  queryOptions({
    queryKey: ["back-to", sessionId, line],
    // Null: it is nowhere in the chat.
    queryFn: async () => {
      let all = timeline
      while (all.earlier && !hasSteps(all, line)) {
        const before = all.earlier.seq
        all = precede(all, await nodes.of(sessionId).node.request("session/earlier", { sessionId, before }))
      }
      return hasSteps(all, line) ? all : null
    },
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: 0,
  })

/** The long texts of a tool call that has ended, which a page only gets when someone looks (see `ToolItem.more`). */
export const wholeQuery = (sessionId: string, { id, more }: ToolItem) =>
  queryOptions({
    queryKey: ["call", sessionId, id, more],
    queryFn: async (): Promise<Whole> =>
      wholeOf(await nodes.of(sessionId).node.request("session/call", { sessionId, toolCallId: id })),
    // Another entry about it makes it another key.
    staleTime: Number.POSITIVE_INFINITY,
    // Whoever pressed hears at once that there is no connection. What is still shown is asked for with the next one.
    networkMode: "always",
    refetchOnReconnect: true,
  })

/** The most that `session/find` takes. */
const LONGEST = 200

/**
 * The messages of a chat that have these words, wherever in its log. `said`: what was said last in it, as there is more
 * to find with that. `orMost`: some of the words may be in what the chat is called. What was found last stays until the next answer: `text` says what that is for.
 */
export const findQuery = (sessionId: string, text: string, said: string, orMost: boolean) =>
  queryOptions({
    queryKey: ["find-in-chat", sessionId, text, said, orMost],
    queryFn: async () => {
      const { node } = nodes.of(sessionId)
      return { text, ...(await node.request("session/find", { sessionId, text: text.slice(0, LONGEST), orMost })) }
    },
    enabled: text !== "",
    placeholderData: (last) => last,
    gcTime: 0,
  })

/** How often what runs is asked for again, while somebody looks at it. */
const LOOKS_MS = 1500

/**
 * More of a task, or of an agent of a workflow. Asked only while its dialog is open, and again and again only while it
 * runs and the page is seen. Once it is over, `runs` is another question: the last lines of it come with that.
 */
export const taskDetailQuery = (sessionId: string, id: string, agent: number | undefined, runs: boolean) =>
  queryOptions({
    queryKey: ["task", sessionId, id, agent ?? null, runs],
    queryFn: () => nodes.of(sessionId).node.request("session/task_detail", { sessionId, id, agent }),
    refetchInterval: runs ? LOOKS_MS : false,
    placeholderData: keepPreviousData,
    gcTime: 0,
  })

/** The last lines of a terminal whose tab is not open, again and again while they are shown. */
export const terminalLookQuery = (sessionId: string, tabId: string) =>
  queryOptions({
    queryKey: ["terminal-look", sessionId, tabId],
    queryFn: () => nodes.of(sessionId).node.request("terminal/look", { sessionId, tabId }),
    refetchInterval: LOOKS_MS,
    gcTime: 0,
  })

/**
 * What a subagent says and does, for its tab: the last part, then only what came since, again and again while it runs
 * and somebody looks, and once more when it has ended. What brought nothing gives back the same object, which draws
 * nothing anew.
 */
export const subagentQuery = (sessionId: string, call: string, agent: number | undefined) =>
  queryOptions({
    queryKey: ["subagent", sessionId, call, agent ?? null],
    queryFn: async ({ client, queryKey }): Promise<Kept> => {
      const after = client.getQueryData<Kept>(queryKey)?.talk.next
      const came = await nodes.of(sessionId).node.request("session/subagent", { sessionId, call, agent, after })
      // With what came meanwhile, such as a part from before.
      return grow(client.getQueryData<Kept>(queryKey), came, "after")
    },
    structuralSharing: false,
    refetchInterval: ({ state: { data } }) =>
      data && (data.talk.state === "running" || !data.settled) ? LOOKS_MS : false,
  })

/** One call of a subagent with its long texts (see `ToolItem.more`). */
export const subagentCallQuery = (sessionId: string, call: string, agent: number | undefined, { id, more }: ToolItem) =>
  queryOptions({
    queryKey: ["subagent-call", sessionId, call, agent ?? null, id, more],
    queryFn: async (): Promise<Whole> =>
      wholeOf(
        await nodes.of(sessionId).node.request("session/subagent_call", { sessionId, call, agent, toolCallId: id }),
      ),
    staleTime: Number.POSITIVE_INFINITY,
    networkMode: "always",
  })
