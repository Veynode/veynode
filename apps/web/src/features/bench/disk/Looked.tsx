import { useQuery } from "@tanstack/react-query"
import { type DiskEntry, type FileContent, mediaType, type Size } from "@veynode/protocol"
import {
  CodeLine,
  fileSticker,
  isMarkdown,
  MediaPlayer,
  Spinner,
  Sticker,
  tokensOf,
  useHighlightedSides,
  whenOf,
} from "@veynode/ui"
import { MessageResponse } from "@veynode/ui/markdown"
import { VirtualList } from "@veynode/virtual-list"
import { type ComponentType, lazy, type ReactNode, Suspense, useEffect, useState } from "react"

import { diskMediaQuery, type Source, sourceOnDisk } from "../../../data/media"
import { type Place, placeKey } from "../../../data/nodes"
import { didNotCome } from "../../../data/streams"
import { type MediaFile, mediaIn, noPreview, type ReadAs, readAs, readIn, tooLargeToPlay } from "../file/no-preview"
import { LINE, lineHeight, lineSamples } from "../file/line-heights"
import { linesOf } from "../file/places"
import { MOST_SAVED } from "../file/saved-as"
import { followLinks } from "../follow-links"
import { OpenPicture } from "./OpenPicture"
import { LARGE, Thumb } from "./Preview"
import { aboutQuery, lookQuery, useStays } from "./queries"
import { kindOf, nameOf, PICTURE, weightOf } from "./where"

/** Nobody reads more of a file that they have not opened. */
const MOST_READ = 40_000

/** How large it would like to be, in px. `free`: it may as well have another shape. */
export type Wish = Size & { free?: true }
const TEXT: Wish = { width: 760, height: 900, free: true }
const CARD: Wish = { width: 480, height: 220, free: true }
const FIRST: Wish = { width: 640, height: 440, free: true }
const VIDEO: Wish = { width: 1280, height: 720 }
const SOUND: Wish = { width: 480, height: 180, free: true }
const TABLE: Wish = { width: 1040, height: 720, free: true }

/**
 * How large it is likely to like to be, by its name and by the small picture of it that the folder has: so a quick look
 * opens at its size, and does not have to change it in front of the person.
 */
export function wishOf({ name, folder }: DiskEntry, small: FileContent | undefined, drawn: Element | null | undefined) {
  if (folder) return CARD
  const as = readAs(name)
  if (as) return READERS[as].wish
  if (PICTURE.test(name) && small?.kind === "picture") {
    if (small.of) return small.of
    // It was not made smaller: it is this small itself.
    if (drawn instanceof HTMLImageElement && drawn.naturalWidth > 0)
      return { width: drawn.naturalWidth, height: drawn.naturalHeight }
  }
  if (/\.[ct]sv$/i.test(name)) return TABLE
  const media = mediaType(name)
  if (media?.startsWith("audio/")) return SOUND
  if (media?.startsWith("video/")) return VIDEO
  return /\.(txt|md|log|json|ya?ml|toml|xml|[cm]?[jt]sx?|py|rs|go|sh|css|html)$/i.test(name) ? TEXT : FIRST
}

/** What reads one of these only loads with the first one. */
const READERS: Record<ReadAs, { Reader: ReturnType<typeof reader>; wish: Wish }> = {
  workbook: { Reader: reader(() => import("../file/sheet/WorkbookFile")), wish: TABLE },
  pdf: { Reader: reader(() => import("../file/pdf/PdfFile")), wish: { width: 860, height: 1100, free: true } },
  zip: { Reader: reader(() => import("../file/archive/ZipFile")), wish: { width: 600, height: 680, free: true } },
}
type ReaderProps = { source: Source; waits: ReactNode; instead: (why: string) => ReactNode }
function reader(load: () => Promise<{ default: ComponentType<ReaderProps> }>) {
  return lazy(load)
}
const CsvTable = lazy(() => import("../file/sheet/CsvTable"))

type LookedProps = {
  place: Place
  path: string
  entry: DiskEntry
  /** Once it is known. */
  onWish?: (wish: Wish) => void
}

/** What is in a file or a folder, as large as there is room for, and without opening it. */
export function Looked(props: LookedProps) {
  return !props.entry.folder && readAs(props.path) ? <Inside {...props} /> : <Shown {...props} />
}

/** What the page reads by itself, all of it. Where it cannot, there is what the computer makes of it. */
function Inside(props: LookedProps) {
  const { place, path, entry, onWish } = props
  const stays = useStays(path)
  // As it is, and no picture of it, for which the computer would take its time.
  const { data, error } = useQuery({
    ...lookQuery(place, path, entry.changed),
    ...(!stays && { enabled: false }),
  })
  const inside = data && readIn(data, path)
  if (error || (data && !inside)) return <Shown {...props} />
  const waits = <Waits {...props} />
  if (!inside) return waits
  const { Reader, wish } = READERS[inside.as]
  return (
    <Suspense fallback={waits}>
      <Read wish={wish} onWish={onWish}>
        <Reader
          source={sourceOnDisk(place, path, inside.version, inside.bytes)}
          waits={waits}
          instead={(why) =>
            // Of a spreadsheet a Mac may still know what it looks like.
            inside.as === "workbook" ? <Shown {...props} why={why} /> : <Card {...props} says={why} />
          }
        />
      </Read>
    </Suspense>
  )
}

function Read({ wish, onWish, children }: { wish: Wish; onWish: LookedProps["onWish"]; children: ReactNode }) {
  useWish(onWish, wish)
  return (
    <div data-part="looked" data-read="">
      {children}
    </div>
  )
}

const Waits = ({ place, path, entry }: LookedProps) => (
  // Of a picture the small one has all of the room until the large one is here.
  <div data-part="looked" data-waits={PICTURE.test(path) ? "picture" : ""}>
    <Thumb place={place} path={path} entry={entry} size={128} />
  </div>
)

/** `why`: the page could not read it by itself. */
function Shown(props: LookedProps & { why?: string }) {
  const { place, path, entry, why } = props
  const { name, folder, changed } = entry
  const stays = useStays(path)
  const { data, error } = useQuery({
    ...lookQuery(place, path, changed, LARGE),
    ...((folder || !stays) && { enabled: false }),
  })
  if (folder) return <FolderCard {...props} />
  if (error) return <Card {...props} says={error.message} />
  if (!data) return <Waits {...props} />
  if (data.kind === "picture") return <Picture {...props} picture={data} />
  if (data.kind === "text" && !why)
    return data.text.trim() === "" ? (
      <Card {...props} says="This file is empty" />
    ) : /\.[ct]sv$/i.test(name) ? (
      <Suspense fallback={<Waits {...props} />}>
        <Read wish={TABLE} onWish={props.onWish}>
          <CsvTable
            keptAs={`look ${placeKey(place)} ${path}`}
            path={path}
            text={data.cut ? data.text.slice(0, data.text.lastIndexOf("\n")) : data.text}
          />
        </Read>
      </Suspense>
    ) : (
      <Text {...props} text={data.text.slice(0, MOST_READ)} />
    )
  const media = mediaIn(data, path)
  if (media) return <Played {...props} file={media} />
  return <Card {...props} says={why ?? noPreview(data, name)} />
}

function useWish(onWish: LookedProps["onWish"], wish: Wish) {
  useEffect(() => onWish?.(wish), [onWish, wish])
}

function Picture({
  place,
  path,
  entry,
  onWish,
  picture: { mimeType, data, of },
}: LookedProps & { picture: Extract<FileContent, { kind: "picture" }> }) {
  const [isBroken, setBroken] = useState(false)
  if (isBroken)
    return <Card {...{ place, path, entry, ...(onWish && { onWish }) }} says="This picture cannot be shown" />
  return (
    <div data-part="looked">
      <OpenPicture place={place} path={path} name={nameOf(entry.name)}>
        <img
          src={`data:${mimeType};base64,${data}`}
          alt={entry.name}
          draggable={false}
          decoding="sync"
          onError={() => setBroken(true)}
          onLoad={({ currentTarget: { naturalWidth: width, naturalHeight: height } }) => {
            // An SVG may only say its shape, or nothing.
            if (width > 0 && height > 0) onWish?.(of ?? { width, height })
          }}
        />
      </OpenPicture>
    </div>
  )
}

/** A link in it to a file has nowhere to go: that would be to open it. */
const NOWHERE = followLinks(() => {})

const samples = lineSamples()

function Text({ path, entry: { name }, text, onWish }: LookedProps & { text: string }) {
  useWish(onWish, TEXT)
  const isProse = isMarkdown(name)
  const coloured = useHighlightedSides(path, undefined, isProse ? undefined : text)?.new
  return (
    <div data-part="looked" data-text={isProse ? "prose" : "code"} {...(isProse && NOWHERE)}>
      {isProse ? (
        <MessageResponse>{text}</MessageResponse>
      ) : (
        <VirtualList
          items={linesOf(text).map((line, i) => ({ id: i + 1, text: line, coloured }))}
          samples={samples}
          height={lineHeight}
          estimate={LINE}
        >
          {({ id: no, text: line, coloured }) => (
            <CodeLine no={no} text={line} tokens={coloured && tokensOf(coloured, no - 1)} />
          )}
        </VirtualList>
      )}
    </div>
  )
}

function Played({ place, path, entry, onWish, file }: LookedProps & { file: MediaFile }) {
  const { data: src, error } = useQuery(diskMediaQuery(place, path, file, MOST_SAVED))
  const kind = file.mimeType.startsWith("audio/") ? "audio" : "video"
  useEffect(() => {
    if (kind === "audio") onWish?.(SOUND)
  }, [kind, onWish])
  return (
    <div
      data-part="looked"
      onLoadedMetadataCapture={({ target }) => {
        if (target instanceof HTMLVideoElement && target.videoWidth > 0)
          onWish?.({ width: target.videoWidth, height: target.videoHeight })
      }}
    >
      <MediaPlayer
        src={src ?? undefined}
        kind={kind}
        name={entry.name}
        waiting={error?.message ?? (src === null ? tooLargeToPlay(file.mimeType) : <Spinner />)}
        onFail={didNotCome}
        autoPlay
      />
    </div>
  )
}

function FolderCard(props: LookedProps) {
  const { data } = useQuery(aboutQuery(props.place, props.path))
  const size =
    data &&
    `${data.more ? "More than " : ""}${weightOf(data.bytes)}, ${data.items.toLocaleString("en")} ${data.items === 1 ? "file" : "files"}`
  return <Card {...props} size={size ?? "…"} />
}

/** What it is, where nothing in it can be seen. */
function Card({ entry, onWish, says, size }: LookedProps & { says?: ReactNode; size?: string }) {
  useWish(onWish, CARD)
  const { name, folder, bytes, changed } = entry
  return (
    <div data-part="looked" data-card="">
      <Sticker kind={folder ? "folder" : fileSticker(name)} size={128} flat={false} />
      <div>
        <b>{nameOf(name)}</b>
        <span>{[kindOf(entry), size ?? weightOf(bytes)].join(" · ")}</span>
        {changed > 0 && <span>Modified {whenOf(changed)}</span>}
        {says && <span>{says}</span>}
      </div>
    </div>
  )
}
