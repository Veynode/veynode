import type { QueryClient } from "@tanstack/react-query"

/** The queries whose data are addresses of Blobs: of `pictures.ts`, `media.ts` and `posters.ts`, which the first page does without. */
export const PICTURE = "picture"
export const MEDIA = "media"
export const POSTER = "poster"
const BLOBS: unknown[] = [PICTURE, MEDIA, POSTER]

/** Has a picture, a video or a sound go a while after nobody has shown it, and its Blob with it. */
export function letGoOfBlobs(queries: QueryClient): void {
  for (const kind of BLOBS) queries.setQueryDefaults([kind], { gcTime: 60_000 })
  const cache = queries.getQueryCache()
  cache.subscribe(({ type, query: { queryKey, state } }) => {
    if (type !== "removed" || !BLOBS.includes(queryKey[0]) || !state.data) return
    // Two chats may have the same one (`keepSent`).
    if (!cache.getAll().some((other) => other.state.data === state.data)) URL.revokeObjectURL(state.data as string)
  })
}
