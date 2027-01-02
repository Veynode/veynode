import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { type Params, serverKey, type Session } from "@veynode/protocol"
import { Action, Actions, Button, fileSticker, SearchInput, Spinner, Sticker, useIsMobile } from "@veynode/ui"
import { useAtomValue, useSetAtom } from "jotai"
import { Undo2Icon } from "lucide-react"
import { type ReactNode, useEffect, useEffectEvent, useMemo, useRef, useState } from "react"

import { nodes } from "../../data/node"
import { useOfSession } from "../../data/use-session"
import type { Place } from "../../data/nodes"
import { useAppNavigator } from "../../navigation"
import { AgentIcon } from "../../shell/AgentIcon"
import { SessionAppIcon } from "../../shell/AppIcon"
import { ComputerIcon } from "../../shell/ComputerIcon"
import { areKeysFree, useFocusesUnasked } from "../../shell/keys-free"
import { Empty } from "../../shell/Page"
import { useKept } from "../../shell/use-kept"
import { useSettled } from "../../shell/use-settled"
import { localPages, matching, type Written, writtenAs } from "./blank"
import { editingCalls, lastChanged } from "./chat-edits"
import { clearedAtom, clearRecentAtom } from "./cleared"
import { isOfSession, type Offer } from "./offers"
import type { AppOffer } from "./offered-apps"
import type { AddChat } from "./use-add-chat"
import type { MoreChats } from "./use-more-chats"
import { shortAddress } from "./links"
import { splitPath } from "./paths"
import { foundQuery } from "./queries"
import { REOPEN } from "./tab-menu"
import { useAll } from "./use-all"
import "./blank.css"

const MOST_FOUND = 8
const MOST_PAGES = 2
const MOST_RECENT = 5

type Chosen =
  | { kind: "chat"; agent: string }
  | { kind: "chat"; chat: string }
  | Offer["what"]
  | Omit<AppOffer, "title">
  | { kind: "web"; url: string }
  | { kind: "file"; path: string }

/** What can be opened in one session. */
type Group = {
  sessionId: string
  /** Beside a chat: the other computer they are on. */
  of?: string | undefined
  /** The computer they are on, where there are several. */
  place?: Place | undefined
  offers: Offer[]
  apps: AppOffer[]
  hasWeb: boolean
}

/** One thing to open: as an icon with its name, or, once the person looks for it, as a row. */
type Choice = {
  key: string
  title: string
  detail?: string | undefined
  icon: (size: number | "row") => ReactNode
  busy?: boolean
  onClick: () => void
}

/**
 * A tab with nothing in it yet: the person says what it becomes. At the top they write an address or a name, under it is
 * what there is, and what the chat was about last. `session`: the chat it is beside.
 */
export function BlankPage({
  groups,
  elsewhere = [],
  session,
  chats,
  closed,
  opening,
  onOpen,
  onReopen,
}: {
  groups: Group[]
  /** What the other computers have for the chat. */
  elsewhere?: Group[]
  session?: Session
  /** The agents for its first chat, or for one more. */
  chats?: AddChat | undefined
  /** The chats of it whose tab was closed. */
  closed?: Pick<MoreChats, "closed" | "open"> | undefined
  /** What is on its way: an App's server may have to start first. */
  opening: Params<"bench/open"> | undefined
  onOpen: OnOpen
  /** Without it no tab was closed just now, or others are there. */
  onReopen: (() => void) | undefined
}) {
  const navigator = useAppNavigator()
  const phone = useIsMobile()
  const [words, setWords] = useKept(`blank ${session?.id ?? ""}`, "")
  const focuses = useFocusesUnasked()
  const field = useRef<HTMLInputElement>(null)
  const writes = useEffectEvent(() => {
    // As in a browser. A keyboard on the screen comes only for a touch.
    if (focuses && areKeysFree()) field.current?.focus({ preventScroll: true })
  })
  useEffect(() => writes(), [])
  const said = words.trim()
  // Beside a chat, what is of the conversation has a row of its own, under no computer.
  const ofSession = session
    ? groups.flatMap(
        ({ sessionId, offers }) =>
          choicesOf({ sessionId, offers: offers.filter(isOfSession), apps: [], hasWeb: false }, opening, onOpen).own,
      )
    : []
  const parts = groups.map((group) => {
    const offers = session ? group.offers.filter((offer) => !isOfSession(offer)) : group.offers
    return { group, ...choicesOf({ ...group, offers }, opening, onOpen) }
  })
  const others = elsewhere
    .map((group) => ({ group, ...choicesOf(group, opening, onOpen) }))
    .filter(({ own, apps }) => own.length + apps.length > 0)
  const [only] = parts.length === 1 && !parts[0]!.group.place ? parts : []
  const marketplace: Choice = {
    key: "store",
    title: "Marketplace",
    icon: (size) => <Sticker kind="store" size={size} />,
    onClick: () => navigator.openOverlay("store", { param: "apps" }),
  }

  const asked = useSettled(said)
  const files = useQuery({
    ...foundQuery(session?.id ?? "", asked),
    enabled: session !== undefined && asked !== "",
    placeholderData: keepPreviousData,
  })
  const written = writtenAs(words)
  const isSure = written?.is === "sure"
  const pages = written ? groups.filter(({ hasWeb }) => hasWeb).map((group) => pageChoice(group, written, onOpen)) : []
  const choicesIn = (those: typeof parts) => those.flatMap(({ own, apps }) => [...own, ...apps])
  const withAgents = (chats?.agents ?? []).map(({ id, name }): Choice => ({
    key: `chat ${id}`,
    title: name,
    // A mark fills its square, and a sticker does not.
    icon: (size) =>
      size === "row" ? (
        <AgentIcon agent={id} size="row" />
      ) : (
        <span className="grid place-items-center" style={{ width: size, height: size }}>
          <AgentIcon agent={id} size={size * 0.75} />
        </span>
      ),
    busy: chats?.adding === id,
    onClick: () => chats?.add(id),
  }))
  const closedChats = (closed?.closed ?? []).map(({ id, agent, title, status, background, unseen }): Choice => ({
    key: `closed ${id}`,
    title,
    detail: status !== "idle" || background ? "Working" : unseen ? "Done, not opened yet" : undefined,
    icon: () => <AgentIcon agent={agent} size="row" />,
    onClick: () => closed?.open(id),
  }))
  const all = [...withAgents, ...closedChats, ...ofSession, ...choicesIn(parts), marketplace, ...choicesIn(others)]
  const { called, beside } = matching(all, said)
  const found: Choice[] =
    said === ""
      ? []
      : [
          ...(isSure ? pages : []),
          ...called,
          ...(session ? (files.data?.paths ?? []) : [])
            .slice(0, MOST_FOUND)
            .map((path) => fileChoice(session!.id, path, onOpen)),
          ...beside,
          ...(isSure ? [] : pages),
        ]

  // Return takes the first one, and waits for the files that may be that.
  const isLooking = !isSure && (files.isFetching || (session !== undefined && asked !== said))
  const [entered, setEntered] = useState<string>()
  const takeFirst = useEffectEvent(() => {
    setEntered(undefined)
    if (entered === words) found[0]?.onClick()
  })
  useEffect(() => {
    if (entered !== undefined && !isLooking) takeFirst()
  }, [entered, isLooking])

  return (
    <div className="min-h-0 flex-1 overflow-y-auto" data-slot="blank-page">
      <div>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            setEntered(words)
          }}
        >
          <SearchInput
            ref={field}
            // A phone's field would cut the long one.
            label={
              phone
                ? "Search or enter an address"
                : session
                  ? "Search the web, files and Apps, or enter an address"
                  : "Search the web and Apps, or enter an address"
            }
            enterKeyHint="go"
            autoComplete="off"
            value={words}
            onChange={(e) => setWords(e.target.value)}
          />
        </form>
        {said !== "" ? (
          found.length > 0 ? (
            <Rows choices={found} />
          ) : (
            !isLooking && <Empty title="Nothing matches" />
          )
        ) : (
          <>
            {onReopen && (
              <Actions>
                <Action icon={<Undo2Icon />} name={REOPEN} onClick={onReopen} />
              </Actions>
            )}
            {withAgents.length > 0 && <Tiles title={closed ? "New chat" : "Chat"} choices={withAgents} />}
            {closedChats.length > 0 && (
              <section>
                <h2>Closed chats</h2>
                <Rows choices={closedChats} />
              </section>
            )}
            {ofSession.length > 0 && (
              <Tiles title={session?.agent === undefined ? "This space" : "This chat"} choices={ofSession} />
            )}
            {only ? (
              <>
                <Tiles title="Open" choices={only.own} />
                <Tiles title="Apps" choices={[...only.apps, marketplace]} />
              </>
            ) : (
              <>
                {parts.map(({ group, own, apps }) => (
                  <Tiles
                    key={group.sessionId}
                    title={group.place ?? ""}
                    choices={[...own, ...apps, ...(session ? [marketplace] : [])]}
                  />
                ))}
                {!session && <Tiles title="More" choices={[marketplace]} />}
              </>
            )}
            {session && <Recent session={session} hasWeb={groups.some(({ hasWeb }) => hasWeb)} onOpen={onOpen} />}
            {others.map(({ group, own, apps }) => (
              <Tiles key={group.of} title={group.place ?? ""} choices={[...own, ...apps]} />
            ))}
          </>
        )}
      </div>
    </div>
  )
}

type OnOpen = (sessionId: string, what: Chosen) => void

function choicesOf(group: Group, opening: Params<"bench/open"> | undefined, open: OnOpen) {
  const { sessionId, of: elsewhere = "", place, offers, apps } = group
  const title = place?.name
  return {
    own: offers.map(({ what, title: name, sticker }): Choice => ({
      key: `${sessionId} ${elsewhere} ${name}`,
      title: name,
      detail: title,
      icon: (size) => <Sticker kind={sticker} size={size} />,
      onClick: () => open(sessionId, what),
    })),
    apps: apps.map(({ kind, server, of, tool, title: name }): Choice => {
      const busy =
        opening?.kind === "entry" &&
        opening.sessionId === sessionId &&
        opening.server === server &&
        opening.of === of &&
        opening.tool === tool
      return {
        key: `${sessionId} ${elsewhere} ${server} ${tool}`,
        title: name,
        detail: title,
        icon: (size) => <SessionAppIcon sessionId={sessionId} server={serverKey(server, of)} size={size} />,
        busy,
        onClick: () => !busy && open(sessionId, { kind, server, of, tool }),
      }
    }),
  }
}

const globe: Choice["icon"] = (size) => <Sticker kind="globe" size={size} />

const pageChoice = ({ sessionId, place }: Group, { url, is }: Written, open: OnOpen): Choice => ({
  key: `${sessionId} page`,
  title: is === "search" ? "Search Google" : shortAddress(url),
  detail: place?.name ?? (is === "search" ? undefined : "Open in Browser"),
  icon: globe,
  onClick: () => open(sessionId, { kind: "web", url }),
})

function fileChoice(sessionId: string, path: string, open: OnOpen): Choice {
  const [name, folder] = splitPath(path)
  return {
    key: `file ${path}`,
    title: name,
    detail: folder || undefined,
    icon: (size) => <Sticker kind={fileSticker(path)} size={size} />,
    onClick: () => open(sessionId, { kind: "file", path }),
  }
}

/** `title`: a computer has its icon beside its name, so that it is not taken for one more kind of thing. */
function Tiles({ title, choices }: { title: string | Place; choices: Choice[] }) {
  const isPlace = typeof title !== "string"
  return (
    <section>
      {isPlace ? (
        <h2 data-computer="">
          <ComputerIcon place={title} size={20} />
          <span>{title.name}</span>
          {title.isHere && <small>This computer</small>}
        </h2>
      ) : (
        <h2>{title}</h2>
      )}
      <ul data-slot="tiles" aria-label={isPlace ? title.name : title}>
        {choices.map(({ key, title: name, icon, busy = false, onClick }) => (
          <li key={key}>
            <button type="button" aria-busy={busy} onClick={onClick}>
              <div data-opening={busy ? "" : undefined}>
                {icon(48)}
                {busy && <Spinner />}
              </div>
              <span>{name}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

const Rows = ({ choices }: { choices: Choice[] }) => (
  <Actions>
    {choices.map(({ key, title, detail, icon, busy, onClick }) => (
      <Action key={key} icon={icon("row")} name={title} detail={detail} end={busy && <Spinner />} onClick={onClick} />
    ))}
  </Actions>
)

/** What the chat was about last: pages of the computer itself, and files. */
function Recent({ session: { id, cwd }, hasWeb, onOpen }: { session: Session; hasWeb: boolean; onOpen: OnOpen }) {
  const { all } = useAll(id, "edits")
  const cleared = useAtomValue(clearedAtom).find(([sessionId]) => sessionId === id)?.[1] ?? 0
  const clear = useSetAtom(clearRecentAtom)
  // One text, which is the same while they are: the chat grows with every word.
  const pages = useOfSession(id, ({ timeline: { items } }) =>
    hasWeb
      ? localPages(items.filter(({ seq }) => seq > cleared))
          .slice(0, MOST_PAGES)
          .join("\n")
      : "",
  )
  const files = useMemo(
    () =>
      lastChanged(
        editingCalls(all).filter(({ seq }) => seq > cleared),
        cwd,
      ),
    [all, cwd, cleared],
  )
  const choices = [
    ...(pages ? pages.split("\n") : []).map((url): Choice => ({
      key: url,
      title: shortAddress(url),
      detail: "Web page",
      icon: globe,
      onClick: () => onOpen(id, { kind: "web", url }),
    })),
    ...files.map((path) => fileChoice(id, path, onOpen)),
  ].slice(0, MOST_RECENT)
  if (choices.length === 0) return null
  return (
    <section>
      <header>
        <h2>From this chat</h2>
        <Button
          variant="ghost"
          size="sm"
          aria-label="Clear what is from this chat"
          // Of a long chat the end may not be here, but how far it is.
          onClick={() => {
            const { seq, missing = 0 } = nodes.of(id).node.session(id).timeline
            clear(id, Math.max(seq, missing))
          }}
        >
          Clear
        </Button>
      </header>
      <Rows choices={choices} />
    </section>
  )
}
