import { keepPreviousData, queryOptions } from "@tanstack/react-query"
import {
  type FoundChat,
  type Params,
  PULLS_SINCE,
  type SearchedUpTo,
  SEARCHES_CHATS,
  WSL_SINCE,
} from "@veynode/protocol"

import { type Place, placeKey } from "../../data/nodes"

/** The pull requests of that computer's chats. `branches`: what they are on, so that a change asks anew. */
export const pullsQuery = ({ id, node, view }: Place, branches: string, shown: boolean) =>
  queryOptions({
    queryKey: ["pulls", id ?? null, branches],
    queryFn: () => node.request("session/pulls", {}),
    enabled: shown && branches !== "" && view.status === "online" && view.protocol >= PULLS_SINCE,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
    // The marks stay while it is asked anew.
    placeholderData: keepPreviousData,
  })

/** Which agents there are on that computer, for whoever shows nothing else of them: for the above all are started. */
export const installedAgentsQuery = (place: Place) =>
  queryOptions({
    queryKey: ["installed-agents", placeKey(place)],
    queryFn: () => place.node.readAgents(true),
    refetchOnWindowFocus: true,
  })

/** The Linux systems that a Windows computer has in WSL. */
export const wslQuery = ({ id, node, view }: Place) =>
  queryOptions({
    queryKey: ["wsl", id ?? null],
    queryFn: () => node.request("terminal/wsl", {}),
    enabled: view.status === "online" && view.system === "windows" && view.protocol >= WSL_SINCE,
  })

/** How the person can sign in to an agent there. It starts for that. */
export const signInsQuery = ({ id, node }: Place, agent: string) =>
  queryOptions({
    queryKey: ["agent-sign-ins", id ?? null, agent],
    queryFn: () => node.request("agent/sign_ins", { id: agent }),
    // Not again when the connection comes back, while the person is at it.
    staleTime: Infinity,
    gcTime: 0,
  })

/** What is in a folder of that computer. Without a path: in the home folder. It is not kept: a folder that went would still be shown. */
export const folderQuery = ({ id, node }: Place, path: string | undefined) =>
  queryOptions({
    queryKey: ["folder", id ?? null, path ?? null],
    queryFn: () => node.request("folder/list", { path }),
    gcTime: 0,
    // The person allows it in the settings of macOS now.
    refetchInterval: ({ state }) => (state.data?.isKept ? 2000 : false),
  })

/** Where a chat of `from` could go on at the computer `to`. `near`: a folder there. Asked anew each time: a folder there may have changed. */
export const placesQuery = (from: Place, sessionId: string, to: string, near: string | undefined) =>
  queryOptions({
    queryKey: ["session-places", sessionId, to, near ?? null],
    queryFn: () => from.node.request("session/places", { sessionId, to, near }),
    gcTime: 0,
  })

/** On which of these computers a project is, and in which folder, by `placeKey`. One that does not answer is left out. */
export const haveQuery = (places: Place[], project: Params<"folder/same"> | undefined) =>
  queryOptions({
    queryKey: ["have-project", places.map(placeKey), project],
    queryFn: async () => {
      const asked = places.map(async (place) => {
        const path = await place.node.request("folder/same", project!).catch(() => null)
        return path === null ? [] : [[placeKey(place), path] as const]
      })
      return Object.fromEntries((await Promise.all(asked)).flat())
    },
    gcTime: 0,
  })

/** Where a project that is not on this computer would come. Asked anew each time: something may be there by now. */
export const placeForQuery = (place: Place, about: Params<"project/place">) =>
  queryOptions({
    queryKey: ["project-place", placeKey(place), about],
    queryFn: () => place.node.request("project/place", about),
    gcTime: 0,
  })

const historyKey = ({ id }: Place, agent: string) => ["history", id ?? null, agent]
/** The chats an agent on that computer has from elsewhere, as they were asked for so far. */
export const historyFilter = (place: Place, agent: string) => ({ queryKey: historyKey(place, agent) })

/** The chats an agent on that computer has from elsewhere. It is asked on until it has told all of them. */
export const historyQuery = (place: Place, agent: string, query: string, limit: number) =>
  queryOptions({
    queryKey: [...historyKey(place, agent), query, limit],
    queryFn: () => place.node.request("history/list", { agent, query, limit }),
    // The last ones stay while others are looked for, but not another agent's.
    placeholderData: (last, from) =>
      historyKey(place, agent).every((part, i) => from?.queryKey[i] === part) ? last : undefined,
    refetchInterval: ({ state }) =>
      state.status === "success" && state.fetchStatus === "idle" && state.data?.reading ? 1 : false,
    refetchIntervalInBackground: true,
  })

/** The name by which the chats on it are found. The one the person sits at has none in the list. */
export const searchedName = ({ isHere, name }: Place) => (isHere ? "" : name)

/** Whether it can look through what was said in its chats. */
export const canSearch = ({ view }: Place) => view.status === "online" && view.protocol >= SEARCHES_CHATS

/** So many chats of each computer. */
const MOST_FOUND = 100
/** `failed`: the computers that did not answer. `more`: there may be other chats. */
type Searched = { found: FoundChat[]; failed: string[]; more: boolean }

/** The chats on these computers in which something was said. What came until now is there while they still search. */
export const searchQuery = (places: Place[], text: string) => {
  const queryKey = ["chat-search", text, places.map(placeKey)]
  return queryOptions({
    queryKey,
    queryFn: async ({ client, signal }) => {
      let all: Searched = { found: [], failed: [], more: false }
      const searchIn = async (place: Place) => {
        let after: SearchedUpTo | undefined
        let count = 0
        do {
          const { found, next } = await place.node.request("session/search", {
            text,
            computer: searchedName(place),
            after,
          })
          // The person has typed on, or closed the search.
          if (signal.aborted) return
          count += found.length
          after = next
          all = {
            ...all,
            found: [...all.found, ...found],
            more: all.more || (count >= MOST_FOUND && next !== undefined),
          }
          if (found.length > 0) client.setQueryData(queryKey, all)
        } while (after && count < MOST_FOUND)
      }
      await Promise.all(
        places.map((place) =>
          searchIn(place).catch(() => {
            all = { ...all, failed: [...all.failed, placeKey(place)] }
          }),
        ),
      )
      return all
    },
    enabled: text !== "",
    // With one more letter most of them still fit: the dialog has those.
    placeholderData: (last: Searched | undefined) => last,
    gcTime: 0,
  })
}
