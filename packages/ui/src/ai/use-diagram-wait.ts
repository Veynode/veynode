import { useEffect, useEffectEvent, useState } from "react"

import { drawOnce, isDarkNow, isSettled, KEPT } from "./diagram-cache"
import { diagramsIn } from "./response-blocks"

/** So long a chat waits for them. */
const WAIT_MS = 3000

/** The last ones, which a chat opens near, and no more than are kept. */
function missingIn(texts: readonly string[]): string[] {
  const codes = texts.flatMap(diagramsIn).slice(-KEPT)
  if (codes.length === 0) return []
  const isDark = isDarkNow()
  return codes.filter((code) => !isSettled(code, isDark))
}

/** Whether one of these texts has a diagram that is not drawn yet. */
export const lacksDiagrams = (texts: readonly string[]): boolean => missingIn(texts).length > 0

/**
 * Draws them for a chat with these texts, none for one that is open. True while that is worth waiting for: the chat then
 * opens with its diagrams, and does not move as they come.
 */
export function useDiagramWait(texts: readonly string[]): boolean {
  const lacks = lacksDiagrams(texts)
  const [isOver, setOver] = useState(false)
  const drawAll = useEffectEvent(() => Promise.all(missingIn(texts).map((code) => drawOnce(code, isDarkNow()))))
  useEffect(() => {
    if (!lacks) return
    const timer = setTimeout(() => setOver(true), WAIT_MS)
    void drawAll().then(() => setOver(true))
    return () => clearTimeout(timer)
  }, [lacks])
  return lacks && !isOver
}
