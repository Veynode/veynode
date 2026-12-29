/** What this page does by itself and what would end with it, such as files that it gives or gets. */
const work = new Set<object>()

/** Whether it would be broken off if the page were loaded anew. */
export const pageHasWork = (): boolean => work.size > 0

const ask = (event: Event) => event.preventDefault()

/** Until what it returns is called, the page is not loaded anew by itself, and who closes it is asked. */
export function holdPage(): () => void {
  const one = {}
  if (work.size === 0) globalThis.addEventListener?.("beforeunload", ask)
  work.add(one)
  return () => {
    if (work.delete(one) && work.size === 0) globalThis.removeEventListener?.("beforeunload", ask)
  }
}
