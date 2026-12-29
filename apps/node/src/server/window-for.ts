/** A page of the web app that is connected. */
export type Hosting = {
  /** The chat whose pages it has itself: see `web/host`. */
  hosts?: string | undefined;
  /** When the person last used it. */
  usedAt?: number | undefined;
};

/** Who has not used the window for so long may be at their phone next. */
const USED_MS = 5 * 60_000;

/**
 * The window that is to have a page of an agent itself, the last one used of those that can. `has`: whether the page is of
 * this chat. None, if the person has used Veynode elsewhere than in a window since: there they would get it from this
 * node, and the window's would be loaded anew for it.
 */
export function windowFor<T extends { data: Hosting }>(
  sockets: Iterable<T>,
  has: (sessionId: string) => boolean,
): T | undefined {
  const used = [...sockets]
    .filter(({ data: { usedAt = 0 } }) => usedAt > 0)
    .toSorted((a, b) => b.data.usedAt! - a.data.usedAt!);
  const last = used[0]?.data;
  if (last?.hosts === undefined || Date.now() - last.usedAt! >= USED_MS) return undefined;
  return used.find(({ data: { hosts } }) => hosts !== undefined && has(hosts));
}
