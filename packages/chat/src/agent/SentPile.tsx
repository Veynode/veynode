import { fileSticker, Popover, PopoverContent, PopoverTrigger, Sticker } from "@veynode/ui"
import { type CSSProperties, use, useState } from "react"

import { AttachedFile } from "./AttachedFile"
import { OpenShownContext } from "./ShownCard"
import type { SentFile } from "./timeline"

/** More than these are a plain list, which scrolls: a longer fan would lean out of the screen. */
const FAN = 7

/**
 * Several files that were sent, in a pile as high as the card of one. A press fans them out as a stack of the Mac's Dock
 * does, over the talk: nothing in it moves.
 */
export function SentPile({ files }: { files: SentFile[] }) {
  const show = use(OpenShownContext)
  const [open, setOpen] = useState(false)
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger data-slot="sent-pile">
        <span data-slot="sent-pile-stickers">
          {files.slice(0, 3).map(({ name, sticker }, i) => (
            <span key={i} data-nth={i + 1}>
              <Sticker kind={sticker ?? fileSticker(name)} size={32} />
            </span>
          ))}
        </span>
        <AttachedFile
          name={`${files.length} files`}
          detail={files.map(({ name }) => name).join(", ")}
          sticker={null}
          className="py-2 pr-4"
        />
      </PopoverTrigger>
      <PopoverContent
        data-slot="sent-fan"
        data-list={files.length > FAN || undefined}
        aria-label={`${files.length} files`}
        side="top"
        align="start"
        sideOffset={6}
        className="w-auto bg-transparent p-0"
      >
        {files.map(({ name, sticker, at, path }, i) => {
          const inside = (
            <>
              <Sticker kind={sticker ?? fileSticker(name)} size={38} />
              <span title={path ?? at ?? name}>{name}</span>
            </>
          )
          const style = { "--i": i } as CSSProperties
          return show && at !== undefined ? (
            <button
              key={i}
              type="button"
              style={style}
              onClick={() => {
                setOpen(false)
                show({ id: at, seq: 0, kind: "shown", name, path: at })
              }}
            >
              {inside}
            </button>
          ) : (
            <div key={i} style={style}>
              {inside}
            </div>
          )
        })}
      </PopoverContent>
    </Popover>
  )
}
