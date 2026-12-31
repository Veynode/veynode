/** How far a transfer was at a time. */
export type Sample = { at: number; done: number }

/** It goes by what came in the last moments: a line gets faster and slower. */
const OVER_MS = 8000
/** From less nothing can be told. */
const LEAST_MS = 1500

export function sampled(before: readonly Sample[], now: Sample): Sample[] {
  const all = [...before, now]
  // The last one from before that time stays: from it is counted.
  const from = all.findLastIndex(({ at }) => at <= now.at - OVER_MS)
  return all.slice(Math.max(0, from))
}

/** Undefined: nothing can be told yet, or it stands still. */
export function paceOf(samples: readonly Sample[], bytes: number): { perSecond: number; left: number } | undefined {
  const [first, last] = [samples[0], samples.at(-1)]
  if (!first || !last || last.at - first.at < LEAST_MS || last.done <= first.done) return undefined
  const perSecond = (1000 * (last.done - first.done)) / (last.at - first.at)
  return { perSecond, left: Math.max(0, bytes - last.done) / perSecond }
}

export function leftOf(seconds: number): string {
  if (seconds < 55) return `${Math.max(5, Math.ceil(seconds / 5) * 5)} s left`
  const minutes = Math.ceil(seconds / 60)
  if (minutes < 60) return `${minutes} min left`
  return `${Math.floor(minutes / 60)} h ${minutes % 60} min left`
}
