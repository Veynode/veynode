import { MOST_PIECE } from "@veynode/protocol"

/** So many pieces are asked for at once, so that a long way to the computer does not stand idle between them. */
export const AT_ONCE = 4
/** A piece that takes longer than this, for each that is on the way, says the line is what is slow: then one by one. */
const SLOW_MS = 1000

type File = { path: string; bytes: number }

/**
 * What is in these files. The answer has the parts of each file, in order. It asks for one piece, and while they come
 * quickly for so many at once: those of one large file, or of several small ones. On a slow line more would only be in
 * the way of what else is said.
 */
export async function readPieces<F extends File>(
  files: readonly F[],
  read: (file: F, from: number, bytes: number) => Promise<Uint8Array<ArrayBuffer>>,
  most: number,
  signal: AbortSignal,
  came: (bytes: number) => void,
  now = () => performance.now(),
): Promise<Uint8Array<ArrayBuffer>[][]> {
  const pieces = files.map((): Uint8Array<ArrayBuffer>[][] => [])
  function* wanted() {
    for (const [at, file] of files.entries())
      for (let from = 0; from < file.bytes; from += MOST_PIECE) yield { at, file, from }
  }
  const todo = wanted()
  let atOnce = 1
  let running = 0
  let isOver = false
  const one = async ({ at, file, from }: { at: number; file: F; from: number }) => {
    const end = Math.min(file.bytes, from + MOST_PIECE)
    const parts: Uint8Array<ArrayBuffer>[] = (pieces[at]![from / MOST_PIECE] = [])
    for (let here = from; here < end && !isOver;) {
      signal.throwIfAborted()
      const began = now()
      // oxlint-disable-next-line no-await-in-loop
      const part = await read(file, here, end - here)
      if (part.length === 0) throw new Error(`${file.path} was changed while it was copied`)
      atOnce = (now() - began) / running < SLOW_MS ? most : 1
      parts.push(part)
      here += part.length
      came(part.length)
    }
  }
  await new Promise<void>((resolve, reject) => {
    const fail = (error: unknown) => {
      // The others ask for nothing more.
      isOver = true
      reject(error)
    }
    const fill = () => {
      while (!isOver && running < atOnce) {
        const next = todo.next()
        if (next.done) break
        running++
        void one(next.value).then(() => {
          running--
          fill()
        }, fail)
      }
      if (running === 0) resolve()
    }
    fill()
  })
  return pieces.map((of) => of.flat())
}
