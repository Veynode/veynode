import { useQuery } from "@tanstack/react-query"
import { type OverlayComponent, useMode } from "@veynode/navigation/react"
import type { Session } from "@veynode/protocol"
import { aboutChat, folded, marked, wordsIn } from "@veynode/protocol/search"
import {
  Button,
  DialogHeader,
  DialogScroll,
  DialogTitle,
  fileSticker,
  SearchInput,
  Spinner,
  Sticker,
  whenOf,
} from "@veynode/ui"
import { heightSample, VirtualList } from "@veynode/virtual-list"
import { useAtom } from "jotai"
import { ArchiveIcon } from "lucide-react"
import { memo, type PointerEvent, type ReactNode, useEffect, useMemo, useState } from "react"

import { sameList } from "../../data/by-frame"
import { nodes, useOfNodes, usePlaces } from "../../data/node"
import { type LivePlace, type Place, placeKey, tooOld } from "../../data/nodes"
import { useAppNavigator } from "../../navigation"
import { useFocusesUnasked } from "../../shell/keys-free"
import { orElse, savedAtom } from "../../shell/use-saved"
import { useListQuery } from "./use-list-query"
import { chosenLook, useRowAction, useRowChoice } from "../../shell/use-row-choice"
import { findAt } from "../bench/chat/find-at"
import { type FoundFile, notesOnFiles, useFoundFiles } from "../bench/disk/found"
import { canBrowse } from "../bench/disk/queries"
import { useOpenFiles } from "../bench/disk/use-open-files"
import { nameOf as fileName } from "../bench/disk/where"
import { homely } from "../../shell/homely"
import { splitPath } from "../bench/paths"
import { computerName, NO_FOLDER, useWhere } from "./folder-name"
import { foundLine } from "./found-line"
import { canSearch, searchedName, searchQuery } from "./queries"
import { SessionIcon } from "./SessionIcon"
import { useSessionLink } from "./session-link"
import { isArchived } from "./use-archive"

/** Until the person has stopped typing. */
const TYPING_MS = 150
/** So many files are among the chats, until the person wants to see all. */
const FEW_FILES = 5

/**
 * Whether files are searched too. The person says so once: a Mac asks whether Veynode may use their documents when it
 * looks there for the first time, and who only looks for a chat would not know why.
 */
const searchesFilesAtom = savedAtom("searches-files", orElse<boolean>(false))

/** `seq`: the entry of its log that a message in it began with. `head`: what stands over the first one of a group. */
type Row = {
  id: string
  session: Session
  line: string | undefined
  at: number
  words: string
  seq?: number | undefined
  head?: string
}
/** A file or a folder, or what stands in the place of files. */
type FileRow = { id: string; words: string; head?: string } & (
  | { file: FoundFile }
  | { does: "search" | "all"; title: string; line: string }
)

/** The session carries its own words. The names supplied by its computer can change separately. */
type IndexedChat = {
  session: Session
  agent: string
  computer: string
  about: string
  last: string | undefined
}

/** The chats of all computers. One is the same as before until something changed that is searched. */
function chatsIn(places: LivePlace[], index: WeakMap<Session, IndexedChat>): IndexedChat[] {
  const chats: IndexedChat[] = []
  for (const place of places) {
    const { sessions, sides, agents, removedAgents } = place.view
    const computer = searchedName(place)
    const names = new Map([...agents, ...removedAgents].map(({ id, name }) => [id, name]))
    const include = (session: Session) => {
      const agent = names.get(session.agent ?? "") ?? ""
      let chat = index.get(session)
      if (!chat || chat.agent !== agent || chat.computer !== computer) {
        chat = {
          session,
          agent,
          computer,
          about: aboutChat(session, agent, computer),
          last: session.said && folded(session.said),
        }
        index.set(session, chat)
      }
      chats.push(chat)
    }
    for (const session of sessions) include(session)
    for (const session of sides) if (session.full) include(session)
  }
  return chats
}

/**
 * The chats and the files of all computers with these words, archived chats too. Files are found by their names. Chats whose title, folder or agent has them are there
 * at once, and below them come those in which they were said, the last words of each at once too. Each shows the place
 * where they were said, as soon as that is found, and opens there.
 */
export const SearchDialog: OverlayComponent = ({ close }) => {
  const navigator = useAppNavigator()
  const linkTo = useSessionLink()
  const where = useWhere()
  const phone = useMode() === "stack"
  const focuses = useFocusesUnasked()
  const places = usePlaces()
  const openFiles = useOpenFiles(undefined)
  const [searchesFiles, setSearchesFiles] = useAtom(searchesFilesAtom)
  /** The words of which all files are wanted. */
  const [allOf, setAllOf] = useState<string>()
  const [input, setInput] = useState("")
  const { query: text, onKeyDownCapture } = useListQuery(input)
  const [settled, setSettled] = useState("")
  useEffect(() => {
    const timer = setTimeout(() => setSettled(input.trim()), TYPING_MS)
    return () => clearTimeout(timer)
  }, [input])
  const words = useMemo(() => wordsIn(text), [text])
  const asked = isEnough(wordsIn(settled)) ? settled : ""
  const { data, isFetching, isPlaceholderData } = useQuery(searchQuery(places.filter(canSearch), asked))
  const files = useFoundFiles(places, searchesFiles ? asked : "")
  /** What is found is for other words, until the person has stopped and the first answer is here. */
  const isLast = settled !== text.trim() || isPlaceholderData
  const isShort = words.length > 0 && !isEnough(words)
  const goesOn = isEnough(words) && (isFetching || files.isLooking || isLast)

  const [index] = useState(() => new WeakMap<Session, IndexedChat>())
  const chats = useOfNodes(() => chatsIn(nodes.view().live, index), sameList)
  // Only previous search hits need to be checked against a chat by id.
  const hasHits = !!data?.found.length
  const all = useMemo(() => {
    if (!hasHits) return
    const about = new Map<string, string>()
    for (const chat of chats) about.set(chat.session.id, chat.about)
    return about
  }, [chats, hasHits])
  const shownWords = words.join(" ")
  const { called, inside } = useMemo(() => {
    /** Whether a line that was found for other words fits these too. */
    const stillFits = (about: string | undefined, line: string) =>
      words.every((word) => String(about).includes(word) || line.includes(word)) &&
      words.some((word) => line.includes(word))
    const said = new Map(
      (isEnough(words) ? (data?.found ?? []) : [])
        .filter((one) => !isLast || stillFits(all?.get(one.sessionId), folded(one.text)))
        .map((one) => [one.sessionId, one]),
    )
    const called: Row[] = []
    const inside: Row[] = []
    for (const { session, about, last } of chats) {
      const { id, updatedAt } = session
      const found = said.size ? said.get(id) : undefined
      // Only words missing from the title, folder and names need a match in the last message.
      let named = true
      let matches = true
      for (const word of words) {
        if (about.includes(word)) continue
        named = false
        if (found || !last?.includes(word)) {
          matches = false
          break
        }
      }
      if (named) {
        // The time is the chat's, even when a line of it is shown.
        called.push({ id, session, line: found?.text, at: updatedAt, words: shownWords, seq: found?.seq })
      } else if (found) {
        inside.push({ id, session, line: found.text, at: found.at, words: shownWords, seq: found.seq })
      } else if (matches && session.said) {
        inside.push({ id, session, line: session.said, at: updatedAt, words: shownWords })
      }
    }
    called.sort((a, b) => b.at - a.at)
    inside.sort((a, b) => b.at - a.at)
    return { called, inside }
  }, [chats, all, words, data, isLast, shownWords])
  const isAll = allOf === text.trim()
  const { found, more } = files
  const { rows, ids } = useMemo(() => {
    const fitting = isEnough(words)
      ? found.filter(({ path }) => {
          const name = folded(fileName(path))
          return words.every((word) => name.includes(word))
        })
      : []
    const fileRows: FileRow[] = (isAll || fitting.length === FEW_FILES + 1 ? fitting : fitting.slice(0, FEW_FILES)).map(
      (file) => ({
        id: `file ${file.id}`,
        file,
        words: shownWords,
      }),
    )
    if (isEnough(words) && !searchesFiles && places.some(canBrowse))
      fileRows.push({
        ...{ id: "files", does: "search", words: "" },
        title: "Search files too",
        line: "By their names, on all your computers",
      })
    else if (fitting.length > fileRows.length)
      fileRows.push({
        ...{ id: "files", does: "all", words: "" },
        title: `Show ${more ? "the first" : "all"} ${fitting.length} files`,
        line: "On all your computers",
      })
    const rows: (Row | FileRow)[] = [
      // Without words it is the list of all chats, which needs no name.
      ...called.map((row, i) => (i === 0 && words.length > 0 ? { ...row, head: "Chats" } : row)),
      ...fileRows.map((row, i) => (i === 0 ? { ...row, head: "Files" } : row)),
      ...inside.map((row, i) => (i === 0 ? { ...row, head: "Messages" } : row)),
    ]
    return { rows, ids: rows.map(({ id }) => id) }
  }, [called, inside, words, shownWords, found, more, isAll, searchesFiles, places])
  const notes = asked && isEnough(words) ? [...notesOn(places, data), ...notesOnFiles(files)] : []

  const choose = useRowAction((row: Row | FileRow) => {
    if ("does" in row) {
      if (row.does === "search") setSearchesFiles(true)
      else setAllOf(text.trim())
      return
    }
    if ("file" in row) {
      const { place, path, folder } = row.file
      close()
      void openFiles({ held: { from: placeKey(place), paths: [path] }, folders: folder ? [path] : [] })
      return
    }
    const { id, session, seq } = row
    if (seq !== undefined) findAt(session, text.trim(), seq, focuses)
    close()
    navigator.navigate(linkTo(id))
  })
  const { field, forget, chosen, point, list } = useRowChoice("Found", ids, (id) =>
    choose(rows.find((row) => row.id === id)!),
  )
  return (
    <div className="flex min-h-0 flex-col gap-6">
      <DialogHeader>
        <DialogTitle>Search</DialogTitle>
      </DialogHeader>
      <SearchInput
        label="Chats, messages and files"
        className="z-10"
        autoFocus={!phone}
        value={input}
        onKeyDownCapture={onKeyDownCapture}
        {...field}
        onChange={(event) => {
          setInput(event.target.value)
          forget()
        }}
      />
      {/* Its rows are as wide as the field, with icon under icon and words under words. It scrolls away behind the field. Other words start from the top. */}
      <DialogScroll
        key={text}
        data-tall=""
        className="-mt-11 scroll-pt-8 pt-8 in-data-[slot=dialog-body]:flex-1 in-data-[slot=dialog-content]:h-[min(28.75rem,50dvh+2.75rem)]"
      >
        <VirtualList
          {...list}
          items={rows}
          samples={samples}
          height={({ head }, _width, by) => (head ? by.first : by.row)}
        >
          {(row) => (
            <Result
              row={row}
              folder={"session" in row && row.line === undefined ? where(row.session) : undefined}
              chosen={row.id === chosen}
              point={point}
              choose={choose}
            />
          )}
        </VirtualList>
        <div
          role="status"
          className="flex flex-col items-center gap-1 px-3 py-3 text-center text-sm text-muted-foreground"
        >
          {goesOn && <Spinner aria-label="Searching" />}
          {isShort && settled === text.trim() && <p>Type one more letter to search what was said</p>}
          {!goesOn && !isShort && rows.length === 0 && <p>Nothing matches</p>}
          {!goesOn && notes.map((note) => <p key={note}>{note}</p>)}
        </div>
      </DialogScroll>
    </div>
  )
}

/** A single letter is in every chat. In Chinese it is a word. */
const isEnough = (words: string[]) => words.some((word) => word.length > 1 || word > "\u2e80")

/** What was not searched, and why. */
function notesOn(places: Place[], data: { failed: string[]; more: boolean } | undefined): string[] {
  const only = (place: Place, why: string) => `${computerName(place)} ${why}. Only its titles were searched`
  return [
    ...(data?.more ? ["There are more chats. Another word finds fewer"] : []),
    ...places.flatMap((place) => {
      if (tooOld(place.view) === "computer" || (place.view.status === "online" && !canSearch(place)))
        return [only(place, "is out of date")]
      if (place.view.status !== "online") return [only(place, "is not connected")]
      return data?.failed.includes(placeKey(place)) ? [only(place, "did not answer")] : []
    }),
  ]
}

const Result = memo(function Result({
  row,
  folder,
  chosen,
  point,
  choose,
}: {
  row: Row | FileRow
  folder: string | undefined
  chosen: boolean
  point: ReturnType<typeof useRowChoice>["point"]
  choose: (row: Row | FileRow) => void
}) {
  const hands = { chosen, onPointerMove: point(row.id), onClick: () => choose(row) }
  return (
    <>
      {row.head && <Head>{row.head}</Head>}
      {"session" in row ? (
        <FoundRow {...row} line={row.line ?? (folder || NO_FOLDER)} {...hands} />
      ) : (
        <FoundFileRow {...row} {...hands} />
      )}
    </>
  )
})

type Hands = { chosen?: boolean; onPointerMove?: (event: PointerEvent) => void; onClick?: () => void }

function FoundRow({ session, line, at, words, ...hands }: Row & { line: string } & Hands) {
  const all = words.split(" ")
  return (
    <RowFrame
      {...hands}
      icon={<SessionIcon session={session} size={20} />}
      name={<Marked pieces={marked(session.title, all)} />}
      line={<Marked pieces={foundLine(line, all)} />}
    >
      {isArchived(session) && <ArchiveIcon className="size-3 text-muted-foreground/70" aria-label="Archived" />}
      <span className="min-w-10.5 flex-none text-right text-xs font-normal text-muted-foreground tabular-nums">
        {whenOf(at)}
      </span>
    </RowFrame>
  )
}

function FoundFileRow({ words, chosen, onPointerMove, onClick, ...row }: FileRow & Hands) {
  const hands = {
    ...(chosen !== undefined && { chosen }),
    ...(onPointerMove && { onPointerMove }),
    ...(onClick && { onClick }),
  }
  if ("does" in row)
    return (
      <RowFrame {...hands} icon={<Sticker kind="folder" size={20} flat={false} />} name={row.title} line={row.line} />
    )
  const { place, path, folder } = row.file
  const name = fileName(path)
  return (
    <RowFrame
      {...hands}
      icon={<Sticker kind={folder ? "folder" : fileSticker(name)} size={20} flat={false} />}
      name={<Marked pieces={marked(name, words.split(" "))} />}
      line={`${place.name} · ${splitPath(homely(path))[1] || "/"}`}
    />
  )
}

type RowFrameProps = Hands & { icon: ReactNode; name: ReactNode; line: ReactNode; children?: ReactNode }

function RowFrame({ icon, name, line, children, chosen = false, onPointerMove, onClick }: RowFrameProps) {
  return (
    <Button
      data-wide
      variant="ghost"
      className={`h-15 w-full justify-start gap-1.5 px-[11px] text-left font-normal max-md:text-base ${chosenLook(chosen)}`}
      tabIndex={-1}
      onPointerMove={onPointerMove}
      onClick={onClick}
    >
      {icon}
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex items-center gap-1.5">
          <span className="min-w-0 flex-1 truncate font-medium">{name}</span>
          {children}
        </span>
        <span className="block truncate text-sm text-muted-foreground">{line}</span>
      </span>
    </Button>
  )
}

/** Every second piece is what was looked for. */
function Marked({ pieces }: { pieces: string[] }): ReactNode {
  return pieces.map((piece, i) =>
    i % 2 === 1 ? (
      <mark key={i} className="bg-transparent text-(--link)">
        {piece}
      </mark>
    ) : (
      piece
    ),
  )
}

const Head = ({ children }: { children: string }) => (
  <div className="flex h-8 items-center px-3 text-xs text-muted-foreground">{children}</div>
)

const sample = (
  <FoundRow
    id=""
    session={{ id: "", title: "Sample", cwd: "", status: "idle", createdAt: 0, updatedAt: 0 }}
    line="Sample"
    at={0}
    words=""
  />
)

const samples = {
  row: heightSample(sample),
  first: heightSample(
    <div>
      <Head>Sample</Head>
      {sample}
    </div>,
  ),
}
