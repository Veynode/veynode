import { fileSticker, Sticker } from "@veynode/ui"
import { useAtomValue } from "jotai"
import { useEffect } from "react"

import { HeldLayer, LOOKS } from "../CarriedTab"
import { heldAtom, setLayer, takeFromOutside } from "./held"
import { give, usePut } from "./transfer"
import { nameOf, thingsOf } from "./where"

/** The files that are dragged through the window, and what becomes of them there. There is one for the whole app. */
export function HeldFiles() {
  const now = useAtomValue(heldAtom)
  const put = usePut()
  useEffect(
    () =>
      takeFromOutside((held, target) => {
        if ("chat" in target) give(held, target.chat)
        else void put(held, target.spot, undefined)
      }),
    [put],
  )
  if (!now) return null
  const {
    held: { paths },
    folders,
    isDrawn = false,
    over,
  } = now
  return (
    <HeldLayer ref={setLayer} isLanding={isDrawn}>
      {over?.can && <div className={`absolute ${LOOKS[over.look]}`} style={over.box} />}
      <div
        data-ghost=""
        hidden={over?.isDrawn}
        className="absolute top-0 left-0 flex flex-col items-start gap-1.5 text-sm whitespace-nowrap [&[hidden]]:hidden"
      >
        {!isDrawn && (
          <div className="flex h-9 items-center gap-2 rounded-md bg-popover pr-3 pl-2 shadow-lg">
            <Sticker
              kind={folders.includes(paths[0]!) ? "folder" : fileSticker(nameOf(paths[0]!))}
              size={24}
              flat={false}
            />
            <span className="max-w-64 truncate">{thingsOf(paths)}</span>
          </div>
        )}
        {over && (
          <span
            className={`rounded-full px-2.5 py-0.5 text-xs ${isDrawn ? "mt-6" : ""} ${over.can ? "bg-primary text-primary-foreground" : "bg-popover text-muted-foreground shadow-lg"}`}
          >
            {over.says}
          </span>
        )}
      </div>
    </HeldLayer>
  )
}
