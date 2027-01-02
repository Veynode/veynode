import { type QueryClient, queryOptions, skipToken } from "@tanstack/react-query"
import { copySize, filmOf } from "@veynode/chat/log"
import { type NamedPicture, namedPictureOf, type PromptContent, withoutPicture } from "@veynode/protocol"

import { PICTURE, POSTER } from "./blobs"
import { bytesOf } from "./coming"
import { nodes } from "./node"

/**
 * The address of a picture that the node only named, or of a copy as large as it is drawn in the chat. The picture is
 * in a Blob, outside the page's own memory. It goes some time after nobody has shown it (`letGoOfBlobs`).
 */
export const pictureQuery = (sessionId: string, named: NamedPicture, which: "copy" | "whole") =>
  queryOptions({
    queryKey: [PICTURE, sessionId, named.name, which],
    queryFn: async ({ signal }) => {
      const within = which === "copy" ? copySize(named) : undefined
      const parts: Uint8Array<ArrayBuffer>[] = []
      // One after the other: on a slow line what else is asked has its turn between two of them.
      for (let from = 0; ;) {
        const { node } = nodes.of(sessionId)
        const { mimeType, bytes, part } = await node.parts.ofPicture({ sessionId, name: named.name, within, from })
        signal.throwIfAborted()
        parts.push(part)
        from += part.length
        if (from >= bytes || part.length === 0) return URL.createObjectURL(new Blob(parts, { type: mimeType }))
      }
    },
    staleTime: Number.POSITIVE_INFINITY,
    ...(which === "whole" && { gcTime: 10_000 }),
  })

/**
 * The picture of a video that was sent from here, which is there before the video is on the disk of the chat's computer:
 * by what its message says of it. Only `keepSent` has one.
 */
export const sentPosterQuery = (sessionId: string, name: string, size: number | undefined) =>
  queryOptions<string>({ queryKey: [POSTER, sessionId, "sent", name, size], queryFn: skipToken })

/** What the person has just sent comes back by its name, and is shown at once. */
export function keepSent(queries: QueryClient, sessionId: string, prompt: PromptContent[]): void {
  for (const part of prompt) {
    const film = filmOf(part)
    if (film && part.type === "file")
      queries.setQueryData(sentPosterQuery(sessionId, part.name, bytesOf(part.data)).queryKey, film.src)
    if (part.type !== "image") continue
    const named = namedPictureOf(withoutPicture(part))
    if (!named) continue
    const { queryKey } = pictureQuery(sessionId, named, "copy")
    if (queries.getQueryData(queryKey)) continue
    // It may be on its way already, for a prompt that was taken back.
    void queries.cancelQueries({ queryKey })
    // The first message goes on in its own chat: by the same address its picture is there at once, by another it would be
    // loaded again, and its place empty until then.
    const [same] = queries.getQueriesData<string>({
      predicate: ({ queryKey: [kind, , name, which], state }) =>
        kind === PICTURE && name === named.name && which === "copy" && state.data !== undefined,
    })
    const blob = () => new Blob([Uint8Array.fromBase64(part.data)], { type: part.mimeType })
    queries.setQueryData(queryKey, same?.[1] ?? URL.createObjectURL(blob()))
  }
}
