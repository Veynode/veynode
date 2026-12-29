import type { Route } from "@veynode/protocol"

/** How this page reaches each computer that it does not come from. By itself, as all that is needed for that loads late. */
export const routes = new Map<string, () => Route>()
/** How it reaches that one now. null: it does not. */
export const routeTo = (computerId: string): Route | null => routes.get(computerId)?.() ?? null
