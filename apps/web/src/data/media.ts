import { type QueryClient, QueryObserver, queryOptions, skipToken } from "@tanstack/react-query"
import { MOST_PIECE } from "@veynode/protocol"

import { MEDIA } from "./blobs"
import { type NodeStore, nodes } from "./node"
import { type Place, placeKey } from "./nodes"
import { streamOf, streamOfChat } from "./streams"

/** `grown`: it is still wanted when more was written at its end meanwhile. */
type MediaFile = { version: string; mimeType: string; bytes: number; grown?: boolean | undefined }

/** How much of it is here, from 0 to 1. `mediaQuery` says so while it loads. */
export const mediaShareQuery = (sessionId: string, path: string, version: string) =>
  queryOptions<number>({ queryKey: ["media-share", sessionId, path, version], queryFn: skipToken, gcTime: 60_000 })

/** All that is in a file on the disk of the chat's computer. */
async function bringParts(
  client: QueryClient,
  sessionId: string,
  path: string,
  { version, mimeType, bytes, grown }: MediaFile,
  signal: AbortSignal,
): Promise<Blob> {
  const share = mediaShareQuery(sessionId, path, version).queryKey
  const parts: Uint8Array<ArrayBuffer>[] = []
  // One after the other: on a slow line what else is asked has its turn between two of them.
  for (let from = 0; from < bytes;) {
    client.setQueryData(share, from / bytes)
    const part = await nodes.of(sessionId).node.parts.ofFile({ sessionId, path, version, from, grown })
    signal.throwIfAborted()
    if (part.length === 0) throw new Error("This file did not come whole")
    parts.push(part)
    from += part.length
  }
  return new Blob(parts, { type: mimeType })
}

/** The address of a file on the disk of the chat's computer, such as a video, once all of it is here. */
export const mediaQuery = (sessionId: string, path: string, { version, mimeType, bytes, grown }: MediaFile) =>
  queryOptions({
    queryKey: [MEDIA, sessionId, path, version],
    queryFn: async ({ signal, client }) =>
      URL.createObjectURL(await bringParts(client, sessionId, path, { version, mimeType, bytes, grown }, signal)),
    staleTime: Number.POSITIVE_INFINITY,
  })

/** Where a player gets the same as it goes on, without all of it being here. Null: it has to come whole (`streamOf`). */
export const streamQuery = (sessionId: string, path: string, { version, mimeType, bytes }: MediaFile) =>
  queryOptions({
    queryKey: ["stream", sessionId, path, version],
    queryFn: () => streamOfChat({ sessionId, path, version, mimeType, bytes }),
    // Without a connection too: a player waits for that by itself.
    networkMode: "always",
    // There may be a way the next time.
    staleTime: ({ state }) => (state.data === null ? 0 : Number.POSITIVE_INFINITY),
  })

const pieceOf = (node: NodeStore, path: string, { version, bytes }: MediaFile, from: number) =>
  node.piece({ path, version, from, bytes: Math.min(MOST_PIECE, bytes - from) })

/**
 * The address of a video or a sound anywhere on the disk of a computer, for a player. It gets it in parts where it can
 * (`streamOf`), and else all of it comes first, if that is no more than `most`: null if it is more.
 */
export const diskMediaQuery = (place: Place, path: string, file: MediaFile, most: number) =>
  queryOptions({
    queryKey: [MEDIA, "disk", placeKey(place), path, file.version],
    queryFn: async ({ signal }): Promise<string | null> => {
      const { version, mimeType, bytes } = file
      const stream = await streamOf({
        key: JSON.stringify(["disk", placeKey(place), path, version]),
        ...{ mimeType, bytes },
        nodeOf: () => place.node,
        read: (node, from) => pieceOf(node, path, file, from),
      })
      if (stream !== null) return stream
      if (bytes > most) return null
      const parts: Uint8Array<ArrayBuffer>[] = []
      for (let from = 0; from < bytes;) {
        signal.throwIfAborted()
        const part = await pieceOf(place.node, path, file, from)
        if (part.length === 0) throw new Error("This file did not come whole")
        parts.push(part)
        from += part.length
      }
      return URL.createObjectURL(new Blob(parts, { type: mimeType }))
    },
    staleTime: Number.POSITIVE_INFINITY,
  })

/** The same for one that is to be saved. It goes on coming when the person looks at something else meanwhile. */
export async function bringFile(
  queries: QueryClient,
  sessionId: string,
  path: string,
  file: MediaFile,
): Promise<string> {
  const query = mediaQuery(sessionId, path, file)
  // It ends when nobody looks at it, as a player that is closed no longer does.
  const leave = new QueryObserver(queries, query).subscribe(() => {})
  try {
    return await queries.fetchQuery(query)
  } finally {
    leave()
  }
}

/** A file that is read a part at a time, wherever it is. */
export type Source = {
  /** Which file it is, whatever is in it. */
  key: string
  version: string
  bytes: number
  /** So much of it comes at once. */
  step: number
  /** `bytes`: no more than `step`. */
  read: (from: number, bytes: number) => Promise<Uint8Array<ArrayBuffer>>
}

/** One of the chat's computer. */
export const sourceOfChat = (sessionId: string, path: string, version: string, bytes: number): Source => ({
  key: `${sessionId} ${path}`,
  version,
  bytes,
  // It always gets as much.
  step: MOST_PIECE,
  read: async (from, count) =>
    (await nodes.of(sessionId).node.parts.ofFile({ sessionId, path, version, from })).subarray(0, count),
})

/** One anywhere on the disk of a computer. */
export const sourceOnDisk = (place: Place, path: string, version: string, bytes: number): Source => ({
  key: `${placeKey(place)} ${path}`,
  version,
  bytes,
  step: MOST_PIECE / 4,
  read: (from, count) => place.node.piece({ path, version, from, bytes: count }),
})

/** What is in it from there on. */
export async function readFrom(
  { step, read }: Source,
  from: number,
  bytes: number,
  signal?: AbortSignal,
): Promise<Uint8Array<ArrayBuffer>> {
  const all = new Uint8Array(bytes)
  for (let at = 0; at < bytes;) {
    signal?.throwIfAborted()
    // One after the other: on a slow line what else is asked has its turn between two of them.
    // oxlint-disable-next-line no-await-in-loop
    const part = await read(from + at, Math.min(step, bytes - at))
    if (part.length === 0) throw new Error("This file did not come whole")
    all.set(part, at)
    at += part.length
  }
  return all
}
