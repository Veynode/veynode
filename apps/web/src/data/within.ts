/** Undefined when it fails, or takes longer than that. */
export async function within<T>(what: Promise<T>, ms: number): Promise<T | undefined> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const late = new Promise<undefined>((resolve) => (timer = setTimeout(() => resolve(undefined), ms)))
  return await Promise.race([what.catch(() => undefined), late]).finally(() => clearTimeout(timer))
}
