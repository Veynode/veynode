import { fileSticker, Sticker } from "@veynode/ui"
import { useAtomValue } from "jotai"

import { HeldLayer, LOOKS } from "../CarriedTab"
import { heldAtom, setLayer } from "./held"
import { nameOf, thingsOf } from "./where"

/** The files that are dragged through the window, and what becomes of them there. There is one for the whole app. */
export function HeldFiles() {
  const now = useAtomValue(heldAtom)
  if (!now) return null
  const {
    held: { paths },
    folders,
    over,
  } = now
  return (
    <HeldLayer ref={setLayer}>
      {over?.can && <div className={`absolute ${LOOKS[over.look]}`} style={over.box} />}
      <div
        data-ghost=""
        hidden={over?.isDrawn}
        className="absolute top-0 left-0 flex flex-col items-start gap-1.5 text-sm whitespace-nowrap [&[hidden]]:hidden"
      >
        <div className="flex h-9 items-center gap-2 rounded-md bg-popover pr-3 pl-2 shadow-lg">
          <Sticker
            kind={folders.includes(paths[0]!) ? "folder" : fileSticker(nameOf(paths[0]!))}
            size={24}
            flat={false}
          />
          <span className="max-w-64 truncate">{thingsOf(paths)}</span>
        </div>
        {over && (
          <span
            className={`rounded-full px-2.5 py-0.5 text-xs ${over.can ? "bg-primary text-primary-foreground" : "bg-popover text-muted-foreground shadow-lg"}`}
          >
            {over.says}
          </span>
        )}
      </div>
    </HeldLayer>
  )
}
