import { useQuery } from "@tanstack/react-query"
import type { DiskEntry } from "@veynode/protocol"
import { fileSticker, Sticker, whenOf } from "@veynode/ui"

import type { Place } from "../../../data/nodes"
import { OpenPicture } from "./OpenPicture"
import { lookQuery, useStays } from "./queries"
import { countOf, kindOf, weightOf } from "./where"

/** What the node makes a small copy of, or sends as it is. */
export const PICTURE = /\.(avif|gif|ico|jpe?g|png|svg|webp)$/i
/** Twice as many px as the largest icon has. */
const THUMB = 256
/** What a quick look asks for too: then it is here already. */
export const LARGE = 1600
/** Nobody reads more of a file that they have not opened. */
const MOST_READ = 20_000

type Props = { place: Place; path: string; entry: DiskEntry }

/** Its sticker, or of a picture what is in it. */
export function Thumb({ place, path, entry: { name, folder, changed, away }, size }: Props & { size: number }) {
  const { data } = useQuery({
    ...lookQuery(place, path, changed, THUMB),
    ...((folder || away || !PICTURE.test(name)) && { enabled: false }),
  })
  if (data?.kind === "picture")
    return <img data-part="thumb" src={`data:${data.mimeType};base64,${data.data}`} alt="" draggable={false} />
  return <Sticker kind={folder ? "folder" : fileSticker(name)} size={size} flat={false} />
}

/** What is in a file, without opening it. */
export function Preview({ place, path, entry }: Props) {
  const { name, folder, changed } = entry
  const stays = useStays(path)
  const { data, error } = useQuery({
    ...lookQuery(place, path, changed, LARGE),
    ...((folder || !stays) && { enabled: false }),
  })
  if (data?.kind === "picture")
    return (
      <div data-part="preview">
        <OpenPicture place={place} path={path} name={name}>
          <img src={`data:${data.mimeType};base64,${data.data}`} alt={name} draggable={false} />
        </OpenPicture>
      </div>
    )
  if (data?.kind === "text" && data.text.trim() !== "")
    return (
      <div data-part="preview" data-text="">
        <pre>{data.text.slice(0, MOST_READ)}</pre>
      </div>
    )
  const says = data?.kind === "media" ? "Open it to play it" : error?.message
  return (
    <div data-part="preview">
      <Sticker kind={folder ? "folder" : fileSticker(name)} size={144} flat={false} />
      {says && <p>{says}</p>}
    </div>
  )
}

/** So many of them are seen, one on the other. */
const PILE = 3

/** Of several that are chosen: how many there are, and how much. */
export const Several = ({ entries }: { entries: DiskEntry[] }) => {
  const bytes = entries.reduce((sum, one) => sum + one.bytes, 0)
  return (
    <>
      <div data-part="preview">
        <div data-part="pile">
          {entries.slice(0, PILE).map(({ name, folder }) => (
            <Sticker key={name} kind={folder ? "folder" : fileSticker(name)} size={128} flat={false} />
          ))}
        </div>
      </div>
      <div data-part="facts">
        <b>{entries.length} items</b>
        <small>{[countOf(entries), bytes > 0 && weightOf(bytes)].filter(Boolean).join(" · ")}</small>
      </div>
    </>
  )
}

export const Facts = ({ entry }: { entry: DiskEntry }) => (
  <div data-part="facts">
    <b>{entry.name}</b>
    <small>
      {[kindOf(entry), !entry.folder && weightOf(entry.bytes), entry.changed > 0 && whenOf(entry.changed)]
        .filter(Boolean)
        .join(" · ")}
    </small>
  </div>
)
