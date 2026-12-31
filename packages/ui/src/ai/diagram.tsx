import { type CSSProperties, useEffect, useRef, useState, useSyncExternalStore } from "react"
import type { CustomRendererProps } from "streamdown/core"

import { CodeBlock } from "./code-block"
import { CopyPanel } from "./copy-panel"
import { drawnOf, drawOnce, isDarkNow } from "./diagram-cache"
import { HOLD_ROOM } from "./hold-room"

function onTheme(tell: () => void): () => void {
  const watch = new MutationObserver(tell)
  watch.observe(document.documentElement, { attributeFilter: ["class"] })
  return () => watch.disconnect()
}

/** A fence of Mermaid as its diagram. Its words until it is one: while it is written, and if it cannot be drawn. */
export function Diagram({ code, isIncomplete }: CustomRendererProps) {
  const isDark = useSyncExternalStore(onTheme, isDarkNow, () => false)
  const [, setTurn] = useState(0)
  const box = useRef<HTMLDivElement>(null)
  // In the other colours until it is drawn in these.
  const drawn = isIncomplete ? undefined : (drawnOf(code, isDark) ?? drawnOf(code, !isDark))
  useEffect(() => {
    if (isIncomplete) return
    let live = true
    const had = drawnOf(code, isDark)
    if (!had)
      void drawOnce(code, isDark).then(() => {
        if (!live) return
        // The picture may be far lower than its words.
        box.current?.dispatchEvent(new Event(HOLD_ROOM, { bubbles: true }))
        setTurn((turn) => turn + 1)
      })
    return () => {
      live = false
    }
  }, [code, isDark, isIncomplete])
  return (
    <div ref={box}>
      {drawn ? (
        <CopyPanel slot="diagram" content={code} className="relative my-3">
          <div data-slot="diagram-room">
            <img
              src={drawn.src}
              alt="Diagram"
              width={drawn.width}
              height={drawn.height}
              style={{ "--natural": `${drawn.width}px` } as CSSProperties}
            />
          </div>
        </CopyPanel>
      ) : (
        <CodeBlock code={code} language="txt" label="Mermaid" className="my-3" />
      )}
    </div>
  )
}
