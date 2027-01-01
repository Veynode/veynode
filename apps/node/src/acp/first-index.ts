/** The first position that matches in a sorted log, or its length. All later positions must match too. */
export function firstIndex<T>(entries: readonly T[], matches: (entry: T) => boolean): number {
  let low = 0;
  let high = entries.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if (matches(entries[middle]!)) high = middle;
    else low = middle + 1;
  }
  return low;
}
