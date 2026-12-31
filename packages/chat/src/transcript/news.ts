/** `news`: it is, or so many things in it are. */
type Row = { id: string; news: boolean | number }

/** The last reply can grow and finish without adding a row. */
export type Reply = { id: string; length: number; done: boolean }

/** What a reader had before them: how many news, from the first one there was. */
export type Seen = { from: string; news: number; reply?: Reply | undefined }

function countIn(rows: Row[], from = 0): number {
  let count = 0
  for (let i = from; i < rows.length; i++) count += Number(rows[i]!.news)
  return count
}

export const seenIn = (rows: Row[], reply?: Reply): Seen | undefined =>
  rows[0] && { from: rows[0].id, news: countIn(rows), reply: reply?.done ? undefined : reply }

/** It was being written when they left the end, and there is more to read now. */
export const completedSince = (seen: Seen | undefined, reply: Reply | undefined): boolean =>
  reply?.done === true && seen?.reply?.id === reply.id && reply.length > seen.reply.length

/** How many came since. Not older rows that were put before the others, but one that has become news in its place. */
export function newsSince(rows: Row[], seen: Seen | undefined): number {
  const from = seen ? rows.findIndex(({ id }) => id === seen.from) : -1
  return seen && from >= 0 ? Math.max(0, countIn(rows, from) - seen.news) : 0
}
