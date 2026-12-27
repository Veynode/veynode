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
 * The window that is to have a page of an agent itself. `has`: whether the page is of this chat. None, if the person has
 * used Veynode somewhere else since: there they would get it from this node, and the window's would be loaded anew for it.
 */
export function windowFor<T extends { data: Hosting }>(
  sockets: Iterable<T>,
  has: (sessionId: string) => boolean,
): T | undefined {
  let last: T | undefined;
  for (const one of sockets) if ((one.data.usedAt ?? 0) > (last?.data.usedAt ?? 0)) last = one;
  const { hosts, usedAt = 0 } = last?.data ?? {};
  return hosts !== undefined && Date.now() - usedAt < USED_MS && has(hosts) ? last : undefined;
}
