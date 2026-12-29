/** "4m", "3h", "2d": the largest part alone, as a row has little room. Nothing for the first minute. */
export function busyFor(ms: number): string | undefined {
  const minutes = Math.floor(ms / 60_000)
  if (minutes < 1) return undefined
  if (minutes < 60) return `${minutes}m`
  const hours = Math.floor(minutes / 60)
  return hours < 24 ? `${hours}h` : `${Math.floor(hours / 24)}d`
}
