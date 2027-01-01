import { mediaType } from "@veynode/protocol"
import { fileSticker } from "@veynode/ui"
import { ArrowUpRightIcon, PlayIcon } from "lucide-react"
import { createContext, use } from "react"

import { AttachedFile } from "./AttachedFile"
import type { ShownItem } from "./timeline"
import { VideoTile } from "./VideoTile"

/** Opens what the agent shows. */
export const OpenShownContext = createContext<((shown: ShownItem) => void) | null>(null)

/** Something that the agent made for the person to see, such as a video or a page. A press opens it. */
export function ShownCard({ item }: { item: ShownItem }) {
  const { name, title, size, path, url, lines, video } = item
  const open = use(OpenShownContext)
  if (video)
    return (
      <VideoTile
        id={item.id}
        name={title ?? name}
        path={path}
        video={video}
        onOpen={open ? () => open(item) : undefined}
      />
    )
  const plays = path !== undefined && mediaType(path) !== undefined
  const Icon = plays ? PlayIcon : ArrowUpRightIcon
  return (
    <button
      type="button"
      data-slot="shown-card"
      aria-label={`${plays ? "Play" : "Open"} ${title ?? name}`}
      className="flex max-w-full min-w-0 items-center gap-3 rounded-2xl bg-muted pr-4 text-left"
      disabled={!open}
      onClick={() => open?.(item)}
    >
      <AttachedFile
        name={title ?? name}
        size={size}
        sticker={url === undefined ? fileSticker(name) : "globe"}
        detail={
          url !== undefined
            ? hostOf(url)
            : [title && name, lines && inWords(lines)].filter(Boolean).join(" · ") || undefined
        }
        className="py-2 pl-2.5"
      />
      <Icon className="size-4 flex-none text-muted-foreground" />
    </button>
  )
}

const inWords = ([first, last]: readonly [number, number]) =>
  first === last ? `Line ${first}` : `Lines ${first}–${last}`
const hostOf = (url: string) => (URL.canParse(url) ? new URL(url).host : url)
