import { useEffect, useEffectEvent, useRef, useState } from "react"

import { FindBar as Bar } from "../../../shell/FindBar"
import type { Found } from "./find"
import type { LivePage } from "./page"
import { usePageView } from "./use-page"

const WAIT_MS = 150

/** How much of the page the floating bar covers, with what is free around it. */
const COVER = { width: 340, height: 56 }

/**
 * Looks for words in the page. Opened anew it takes the keys again. `scale`: how large the page is shown that it floats
 * over, as in a file and a chat. Without one it is a row above the page.
 */
export function FindBar({
  page,
  asked,
  scale,
  onClose,
}: {
  page: LivePage
  asked: number
  scale?: number
  onClose: () => void
}) {
  const [text, setText] = useState("")
  const [found, setFound] = useState<Found>()
  const { url, isLoading } = usePageView(page)
  const turn = useRef(0)
  const find = (step: number, text: string) => {
    const mine = ++turn.current
    const cover = scale && { width: COVER.width / scale, height: COVER.height / scale }
    void page.find(text, step, cover || undefined).then(
      (found) => mine === turn.current && setFound(text.trim() ? found : undefined),
      () => {},
    )
  }
  const look = useEffectEvent(find)
  // Another page has none of the marks.
  useEffect(() => {
    if (isLoading) return
    const timer = setTimeout(() => look(0, text), WAIT_MS)
    return () => clearTimeout(timer)
  }, [text, url, isLoading])
  useEffect(() => () => void page.find("", 0).catch(() => {}), [page])
  const bar = (
    <Bar
      look={scale === undefined ? undefined : "float"}
      label="Find in page"
      text={text}
      onText={setText}
      found={found}
      onStep={(by) => find(by, text)}
      onClose={onClose}
      asked={asked}
    />
  )
  if (scale === undefined) return bar
  return (
    // On a phone on its side the keys are at the right: see RemotePage.
    <div className="absolute top-2 right-3 w-80 max-w-[calc(100%-24px)] in-data-remote-screen:sideways:right-[calc(var(--stack-inset-right,0px)+72px)]">
      {bar}
    </div>
  )
}
