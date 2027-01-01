/** Fails with `late` after so long. The work itself goes on. */
export async function inTime<T>(work: Promise<T>, ms: number, late: string | (() => string)): Promise<T> {
  const over = Promise.withResolvers<never>();
  const fail = () => over.reject(new Error(typeof late === "string" ? late : late()));
  const timer = setTimeout(fail, ms);
  return await Promise.race([work, over.promise]).finally(() => clearTimeout(timer));
}

/** Fails at once when it is given up from now on. `tell`: has whoever does the work hear of it. */
export async function untilAborted<T>(work: Promise<T>, signal: AbortSignal | undefined, tell?: () => void) {
  const stopped = Promise.withResolvers<never>();
  const stop = () => {
    tell?.();
    stopped.reject(signal?.reason);
  };
  signal?.addEventListener("abort", stop, { once: true });
  return await Promise.race([work, stopped.promise]).finally(() => signal?.removeEventListener("abort", stop));
}
