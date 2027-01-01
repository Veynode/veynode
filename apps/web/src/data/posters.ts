import { queryOptions } from "@tanstack/react-query"
import { filmFrom } from "@veynode/chat"

import { POSTER } from "./blobs"
import { didNotCome, streamOfChat } from "./streams"

/** A browser that cannot read a video does not always say so. */
const MOST_MS = 90_000

export class NoPoster extends Error {
  /** `failed`: the file did not come, which may go better the next time. `format`: the browser cannot draw it. */
  readonly why: "failed" | "format"

  constructor(why: "failed" | "format") {
    super(why)
    this.why = why
  }
}

/**
 * The address of a picture out of a video on the disk of the chat's computer. The browser draws it from the few parts of
 * the file that it needs for that. Null where it cannot have parts: all of the file is too much for one picture.
 */
export const posterQuery = (
  sessionId: string,
  path: string,
  file: { version: string; mimeType: string; bytes: number },
) =>
  queryOptions({
    queryKey: [POSTER, sessionId, path, file.version],
    queryFn: async () => {
      const src = await streamOfChat({ sessionId, path, ...file })
      if (src === null) return null
      try {
        const { picture } = await oneByOne(() => filmFrom(src, file.bytes, MOST_MS))
        return URL.createObjectURL(picture)
      } catch {
        throw new NoPoster(didNotCome(src) ? "failed" : "format")
      }
    },
    staleTime: ({ state }) => (state.data === null ? 0 : Number.POSITIVE_INFINITY),
    // It is small, and was some work.
    gcTime: 30 * 60_000,
    networkMode: "always",
    // One that failed: it may have been for the connection.
    refetchOnReconnect: true,
    retry: false,
    retryOnMount: false,
  })

/** A phone reads only a few videos at once, and one that the person plays comes first. */
let last: Promise<unknown> = Promise.resolve()
function oneByOne<T>(work: () => Promise<T>): Promise<T> {
  const next = last.then(work, work)
  last = next.catch(() => {})
  return next
}
