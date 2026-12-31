import type { Drawn } from "./diagram-engine"

/** So that one that was drawn is there at once, as high as it was, when its row comes back. */
const done = new Map<string, Drawn>()
/** What is not a diagram stays so. */
const failed = new Set<string>()
const drawing = new Map<string, Promise<void>>()
export const KEPT = 50

export const isDarkNow = () => document.documentElement.classList.contains("dark")

/** The same words with and without the line break at their end, as those who hand them on differ. */
const keyOf = (code: string, isDark: boolean) => `${isDark}\n${code.replace(/\n+$/, "")}`

export const drawnOf = (code: string, isDark: boolean): Drawn | undefined => done.get(keyOf(code, isDark))

export const isSettled = (code: string, isDark: boolean): boolean => {
  const key = keyOf(code, isDark)
  return done.has(key) || failed.has(key)
}

/** Once it is drawn, or cannot be. */
export function drawOnce(code: string, isDark: boolean): Promise<void> {
  const key = keyOf(code, isDark)
  if (isSettled(code, isDark)) return Promise.resolve()
  const known = drawing.get(key)
  if (known) return known
  // It is large, and most chats have no diagram: it is loaded with the first one.
  const next = import("./diagram-engine")
    .then(
      ({ draw }) =>
        draw(code, isDark).then(
          (picture) => {
            done.set(key, picture)
            if (done.size > KEPT) done.delete(done.keys().next().value!)
          },
          () => void failed.add(key),
        ),
      // Without what draws them, the next one tries again.
      () => {},
    )
    .finally(() => drawing.delete(key))
  drawing.set(key, next)
  return next
}
