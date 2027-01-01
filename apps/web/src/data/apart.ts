/** In the address of a window that was opened for a tab let go beside all windows: see `CarriedTab.tsx`. */
export const APART = "apart"
const TABS = `${APART}-tabs`

const first = typeof window === "undefined" ? undefined : new URLSearchParams(location.search)

/** Storage may be off: then it is such a window until its page is loaded again. */
function kept(name: string): string | null {
  try {
    return sessionStorage.getItem(name)
  } catch {
    return null
  }
}
function keep(name: string, text: string): void {
  try {
    sessionStorage.setItem(name, text)
  } catch {
    // See above.
  }
}

/**
 * Whether this is such a window. It is for its tab: the sidebar is closed at first, and its page Tabs has only the tabs
 * that came to it. It stays one when its page is loaded again, and the address says so only the first time.
 */
export const isApart = first !== undefined && (first.has(APART) || kept(APART) !== null)
if (isApart) keep(APART, "yes")

/** The tabs such a window had before its page was loaded again, or the one it was opened for. */
export function tabsAtFirst(): string[] {
  try {
    const tabs: unknown = JSON.parse(kept(TABS) ?? "null")
    if (Array.isArray(tabs)) return (tabs as unknown[]).filter((one) => typeof one === "string")
  } catch {
    // Something else has written it.
  }
  return first?.getAll("tab") ?? []
}
export const keepTabs = (tabs: readonly string[]): void => keep(TABS, JSON.stringify(tabs))
