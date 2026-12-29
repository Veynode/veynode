import type { Session } from "@veynode/protocol";

/** So long nothing was written in it: what comes then is a new beginning. */
const REST_MS = 5 * 60_000;

/**
 * The times of a chat that went on in another program, `at` then. The lists have it by `endedAt`, so that is told only
 * once `rests` says that it is done there. Where nobody knows that (undefined), it is told as the chat goes on after a
 * rest: with each word, two of them would change places all the time.
 */
export function wentOn(
  { updatedAt }: Pick<Session, "updatedAt">,
  at: number,
  rests: boolean | undefined,
): Pick<Session, "updatedAt" | "endedAt"> {
  const now = Math.max(updatedAt, Math.round(at));
  return { updatedAt: now, ...((rests ?? now - updatedAt > REST_MS) && { endedAt: now }) };
}
