import { fileSticker, Sticker } from "@veynode/ui"
import { useAtomValue } from "jotai"
import { useEffect, useState } from "react"

import { HeldLayer, LOOKS } from "../CarriedTab"
import { heldAtom, setLayer, takeFromOutside } from "./held"
import { give, type Picture, picturesOf, usePut } from "./transfer"
import { type Held, nameOf, thingsOf } from "./where"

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
        // The pointer is in the middle of the picture, as when the system drags it on.
        className={`absolute top-0 left-0 flex flex-col gap-1.5 text-sm whitespace-nowrap [&[hidden]]:hidden ${isDrawn ? "items-start" : "items-center [translate:calc(-50%-10px)_-40px]"}`}
      >
        {!isDrawn && <Dragged held={now.held} isFolder={folders.includes(paths[0]!)} />}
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

/** As the Finder shows what is dragged: the picture, and the name under it. */
function Dragged({ held, isFolder }: { held: Held; isFolder: boolean }) {
  const { paths } = held
  const [picture, setPicture] = useState<Picture>()
  useEffect(() => void picturesOf(held).then(([first]) => setPicture(first)), [held])
  return (
    <div className="flex flex-col items-center gap-1">
      <div className="relative flex size-16 items-center justify-center">
        {picture ? (
          <img src={`data:${picture.mimeType};base64,${picture.data}`} alt="" className="max-h-16 max-w-16 shadow-lg" />
        ) : (
          <Sticker kind={isFolder ? "folder" : fileSticker(nameOf(paths[0]!))} size={64} flat={false} />
        )}
        {paths.length > 1 && (
          <span className="absolute -top-1 -right-2 rounded-full bg-destructive px-1.5 text-xs text-white">
            {paths.length}
          </span>
        )}
      </div>
      <span className="max-w-36 truncate rounded-md bg-primary px-1.5 text-xs text-primary-foreground">
        {thingsOf(paths)}
      </span>
    </div>
  )
}
