import { type OverlayComponent, useMode, useStackState } from "@veynode/navigation/react"
import { type ComponentProps, useEffect, useRef, useState } from "react"

import { useAppNavigator } from "../../../navigation"
import { paramOf } from "../tab-menu"
import { useRecent } from "../recent-tabs"
import { WHOLE } from "../global-tabs"
import { useGlobalTabs } from "../use-global"
import { useBenchTabs } from "../use-tabs"
import { type GridTab, TabGrid } from "./TabGrid"

type Props = ComponentProps<OverlayComponent>

/** The tabs of a chat as cards, on a phone. The overlay is about the chat, or about none: then they are those of Global. */
export const TabsOverlay: OverlayComponent = (props) =>
  props.overlay.param === undefined ? <OfGlobal {...props} /> : <OfChat {...props} sessionId={props.overlay.param} />

function OfGlobal(props: Props) {
  const { tabs, front, ...global } = useGlobalTabs()
  return (
    <Grid
      {...props}
      tabs={tabs}
      front={front?.key}
      recent={useRecent(WHOLE)}
      onSelect={global.select}
      onClose={(key) => global.closeInGrid([key])}
      onMove={global.move}
      onNew={global.addBlank}
    />
  )
}

function OfChat({ sessionId, ...props }: Props & { sessionId: string }) {
  const { tabs, front, ...bench } = useBenchTabs(sessionId)
  const keyOf = (id: string) => paramOf(sessionId, id)
  const idOf = (key: string) => key.slice(sessionId.length + 1)
  return (
    <Grid
      {...props}
      tabs={tabs.map((tab) => ({ key: keyOf(tab.id), sessionId, tab }))}
      front={front && keyOf(front.id)}
      recent={useRecent(sessionId).map(keyOf)}
      onSelect={(key) => bench.select(key === undefined ? undefined : idOf(key))}
      onClose={(key) => bench.closeInGrid([idOf(key)])}
      onMove={(key, to) => bench.move(idOf(key), to)}
      onNew={() => bench.addBlank(bench.used)}
    />
  )
}

/** The page under it stays at its tab until the grid is left, whichever way: then it goes to the one that was chosen. */
function Grid({
  overlay,
  close,
  closing,
  onGone,
  tabs,
  front,
  recent,
  onSelect,
  onNew,
  ...grid
}: Props & {
  tabs: GridTab[]
  front: string | undefined
  /** Those that were in front, the last one first. */
  recent: readonly string[]
  /** Without one: the page is a blank one. */
  onSelect: (key: string | undefined) => void
  onClose: (key: string) => void
  onMove: (key: string, to: number) => void
  onNew: () => void
}) {
  const navigator = useAppNavigator()
  const { overlays } = useStackState()
  const phone = useMode() === "stack"
  const [chosen, setChosen] = useState<string>()
  /** Where the current one stood, for when it is closed and none was seen before: the next one takes its place. */
  const [at, setAt] = useState(0)
  const positions = new Map(tabs.map(({ key }, index) => [key, index]))
  const first = [chosen, front, ...recent].find((key) => key !== undefined && positions.has(key))
  const place = first === undefined ? undefined : positions.get(first)
  const current = tabs[place ?? Math.min(at, tabs.length - 1)]?.key
  if (place !== undefined && place !== at) setAt(place)

  const isLeft = useRef(false)
  useEffect(() => {
    if (!closing) return void (isLeft.current = false)
    if (isLeft.current) return
    isLeft.current = true
    if (current !== front) onSelect(current)
  }, [closing, current, front, onSelect])
  // After a reload the node has yet to tell which there are.
  const [isTold, setIsTold] = useState(tabs.length > 0)
  if (!isTold && tabs.length > 0) setIsTold(true)
  // A wide window has them in a row, and without any there is nothing to choose from.
  const isOver = !phone || (isTold && tabs.length === 0)
  useEffect(() => {
    if (isOver && !closing) close()
  }, [isOver, closing, close])

  return (
    <TabGrid
      {...grid}
      tabs={tabs}
      current={current}
      isTop={overlays.at(-1)?.key === overlay.key}
      closing={closing}
      onSelect={(key) => {
        setChosen(key)
        close()
      }}
      onMenu={(key) => {
        if (navigator.getState().overlays.at(-1)?.key === overlay.key) navigator.openOverlay("tab", { param: key })
      }}
      onNew={() => {
        close()
        onNew()
      }}
      onLeave={close}
      onGone={onGone}
    />
  )
}
