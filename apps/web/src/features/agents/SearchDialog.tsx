import { useQuery } from "@tanstack/react-query"
import { type OverlayComponent, useMode } from "@veynode/navigation/react"
import type { Session } from "@veynode/protocol"
import { aboutChat, folded, marked, wordsIn } from "@veynode/protocol/search"
import { Button, DialogHeader, DialogScroll, DialogTitle, SearchInput, Spinner, whenOf } from "@veynode/ui"
import { heightSample, VirtualList } from "@veynode/virtual-list"
import { ArchiveIcon } from "lucide-react"
import { type PointerEvent, type ReactNode, useEffect, useState } from "react"

import { useNodes } from "../../data/node"
import { type Place, placeKey, tooOld } from "../../data/nodes"
import { useAppNavigator } from "../../navigation"
import { chosenLook, useRowChoice } from "../../shell/use-row-choice"
import { findAt } from "../bench/chat/finding"
import { computerName, NO_FOLDER, useWhere } from "./folder-name"
import { foundLine } from "./found-line"
import { canSearch, searchedName, searchQuery } from "./queries"
import { SessionIcon } from "./SessionIcon"
import { useSessionLink } from "./session-link"
import { isArchived } from "./use-archive"

/** Until the person has stopped typing. */
const TYPING_MS = 150

/** `seq`: the entry of its log that a message in it began with. `head`: what stands over the first one of a group. */
type Row = {
  id: string
  session: Session
  line: string
  at: number
  words: string
  seq?: number | undefined
  head?: string
}

/**
 * The chats of all computers with these words, archived ones too. Those whose title, folder or agent has them are there
 * at once, and below them come those in which they were said, the last words of each at once too. Each shows the place
 * where they were said, as soon as that is found, and opens there.
 */
export const SearchDialog: OverlayComponent = ({ close }) => {
  const navigator = useAppNavigator()
  const linkTo = useSessionLink()
  const where = useWhere()
  const phone = useMode() === "stack"
  const { places } = useNodes()
  const [text, setText] = useState("")
  const [settled, setSettled] = useState("")
  useEffect(() => {
    const timer = setTimeout(() => setSettled(text.trim()), TYPING_MS)
    return () => clearTimeout(timer)
  }, [text])
  const words = wordsIn(text)
  const asked = isEnough(wordsIn(settled)) ? settled : ""
  const { data, isFetching, isPlaceholderData } = useQuery(searchQuery(places.filter(canSearch), asked))
  /** What is found is for other words, until the person has stopped and the first answer is here. */
  const isLast = settled !== text.trim() || isPlaceholderData
  const isShort = words.length > 0 && !isEnough(words)
  const goesOn = isEnough(words) && (isFetching || isLast)

  const chats = places.flatMap((place) => {
    const nameOf = new Map([...place.view.agents, ...place.view.removedAgents].map(({ id, name }) => [id, name]))
    return place.view.sessions.map((session) => ({
      session,
      about: aboutChat(session, nameOf.get(session.agent ?? "") ?? "", searchedName(place)),
    }))
  })
  const all = new Map(chats.map((chat) => [chat.session.id, chat]))
  const has = (about: string) => words.every((word) => about.includes(word))
  /** Whether a line that was found for other words fits these too. */
  const stillFits = (about: string | undefined, line: string) =>
    has(`${about}\n${line}`) && words.some((word) => line.includes(word))
  const said = new Map(
    (isEnough(words) ? (data?.found ?? []) : [])
      .filter((one) => !isLast || stillFits(all.get(one.sessionId)?.about, folded(one.text)))
      .map((one) => [one.sessionId, one]),
  )
  const called = chats
    .filter(({ about }) => has(about))
    .map(({ session }): Row => {
      const { id, updatedAt: at } = session
      const found = said.get(id)
      // The time is the chat's, by which these are in order, also when a line of it is shown.
      return {
        id,
        session,
        line: found?.text ?? (where(session) || NO_FOLDER),
        at,
        words: words.join(" "),
        seq: found?.seq,
      }
    })
    .toSorted((a, b) => b.at - a.at)
  const inside = chats
    .flatMap(({ session, about }): Row[] => {
      const { id, updatedAt } = session
      if (has(about)) return []
      const found = said.get(id)
      if (found) return [{ id, session, line: found.text, at: found.at, words: words.join(" "), seq: found.seq }]
      if (!session.said || !has(`${about}\n${folded(session.said)}`)) return []
      return [{ id, session, line: session.said, at: updatedAt, words: words.join(" ") }]
    })
    .toSorted((a, b) => b.at - a.at)
  const rows = [
    // Without words it is the list of all chats, which needs no name.
    ...called.map((row, i) => (i === 0 && words.length > 0 ? { ...row, head: "Chats" } : row)),
    ...inside.map((row, i) => (i === 0 ? { ...row, head: "Messages" } : row)),
  ]
  const notes = asked && isEnough(words) ? notesOn(places, data) : []

  const choose = ({ id, session, seq }: Row) => {
    if (seq !== undefined) findAt(session, text.trim(), seq, !phone)
    close()
    navigator.navigate(linkTo(id))
  }
  const { field, forget, chosen, point, list } = useRowChoice(
    "Chats",
    rows.map(({ id }) => id),
    (id) => choose(rows.find((row) => row.id === id)!),
  )
  return (
    <div className="flex min-h-0 flex-col gap-6">
      <DialogHeader>
        <DialogTitle>Search chats</DialogTitle>
      </DialogHeader>
      <SearchInput
        label="Title, folder or what was said"
        className="z-10"
        autoFocus={!phone}
        value={text}
        {...field}
        onChange={(event) => {
          setText(event.target.value)
          forget()
        }}
      />
      {/* Its rows are as wide as the field, with icon under icon and words under words. It scrolls away behind the field. Other words start from the top. */}
      <DialogScroll
        key={text}
        data-tall=""
        className="-mt-11 scroll-pt-8 pt-8 max-md:flex-1 md:h-[min(28.75rem,50dvh+2.75rem)]"
      >
        <VirtualList
          {...list}
          items={rows.map((row) => ({ ...row, chosen: row.id === chosen }))}
          samples={samples}
          height={({ head }, _width, by) => (head ? by.first : by.row)}
        >
          {(row) => (
            <>
              {row.head && <Head>{row.head}</Head>}
              <FoundRow {...row} onPointerMove={point(row.id)} onClick={() => choose(row)} />
            </>
          )}
        </VirtualList>
        <div
          role="status"
          className="flex flex-col items-center gap-1 px-3 py-3 text-center text-sm text-muted-foreground"
        >
          {goesOn && <Spinner aria-label="Searching" />}
          {isShort && settled === text.trim() && <p>Type one more letter to search what was said</p>}
          {!goesOn && !isShort && rows.length === 0 && <p>No chat matches</p>}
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
    ...(data?.more ? ["There are more. Another word finds fewer"] : []),
    ...places.flatMap((place) => {
      if (tooOld(place.view) === "computer" || (place.view.status === "online" && !canSearch(place)))
        return [only(place, "is out of date")]
      if (place.view.status !== "online") return [only(place, "is not connected")]
      return data?.failed.includes(placeKey(place)) ? [only(place, "did not answer")] : []
    }),
  ]
}

type FoundRowProps = Row & { chosen?: boolean; onPointerMove?: (event: PointerEvent) => void; onClick?: () => void }

function FoundRow({ session, line, at, words, chosen = false, onPointerMove, onClick }: FoundRowProps) {
  const all = words.split(" ")
  return (
    <Button
      data-wide
      variant="ghost"
      className={`h-15 w-full justify-start gap-1.5 px-[11px] text-left font-normal max-md:text-base ${chosenLook(chosen)}`}
      tabIndex={-1}
      onPointerMove={onPointerMove}
      onClick={onClick}
    >
      <SessionIcon session={session} size={20} />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex items-center gap-1.5">
          <span className="min-w-0 flex-1 truncate font-medium">
            <Marked pieces={marked(session.title, all)} />
          </span>
          {isArchived(session) && <ArchiveIcon className="size-3 text-muted-foreground/70" aria-label="Archived" />}
          <span className="min-w-10.5 flex-none text-right text-xs font-normal text-muted-foreground tabular-nums">
            {whenOf(at)}
          </span>
        </span>
        <span className="block truncate text-sm text-muted-foreground">
          <Marked pieces={foundLine(line, all)} />
        </span>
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
