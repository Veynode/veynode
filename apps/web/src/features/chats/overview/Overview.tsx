import { useMode, usePage } from "@veynode/navigation/react"
import type { Session } from "@veynode/protocol"
import { heightSample, VirtualList } from "@veynode/virtual-list"
import { CheckIcon, PlusIcon } from "lucide-react"
import { memo, type ReactNode, useEffect, useState } from "react"

import { sameList } from "../../../data/by-frame"
import { nodes, useNode, useOfNodes, usePlaces } from "../../../data/node"
import { isHeld, isPlaceHeld, type Place, placeKey } from "../../../data/nodes"
import { rowsOf } from "../../../data/row-of"
import { NEW_CHAT, useStarting } from "../../../data/unsent"
import { useAppNavigator } from "../../../navigation"
import { useOnlyControlled } from "../../../shell/account"
import { later } from "../../../shell/later"
import { NotConnected } from "../../../shell/NotConnected"
import { Page } from "../../../shell/Page"
import { Computers } from "../../bench/Computers"
import { Apps } from "./Apps"
import { CARD, ChatCard } from "./ChatCard"
import { type Offered, offeredBy, refreshed, rowOf } from "./offered"
import { columnsOf, needsPerson, NOBODY, standsOf } from "./stands"
import "./overview.css"

/** Seldom there: at a Mac that lacks a permission. */
const AllowMac = later(async () => (await import("./AllowMac")).AllowMac, null)
/** Seldom there: until the first chat. */
const FirstStart = later(async () => (await import("./FirstStart")).FirstStart, null)

const MINUTE = 60_000
/** A computer that has not answered by then may never do. */
const ANSWER_MS = 1500
/** While there are fewer computers, the next one has its place beside them. */
const IN_A_ROW = 3

/** All chats are as high as this one. */
const samples = {
  chat: heightSample(
    <div data-slot={CARD.row}>
      <div data-slot={CARD.chat} />
    </div>,
  ),
}

/**
 * What there is on all computers, over the composer of New: the computers and their Apps, what needs the person, what
 * works, and what was done last. A phone has the computers and what the chats say in its list, and not this.
 */
export function Overview() {
  const isThere = isHeld(useNode())
  const places = usePlaces()
  // What a chat does now, nobody knows without its node.
  const sessions = useAsSent(
    useOfNodes(
      () =>
        nodes
          .view()
          .live.flatMap((place) => (isPlaceHeld(place) ? rowsOf(place.view) : []))
          .filter(({ archivedAt }) => archivedAt === undefined),
      sameList,
    ),
  )
  const isSettled = useSettled(places.some(({ view }) => view.status === "connecting"))
  const [waiting, working, finished] = useColumns(sessions, isSettled)
  const apps = useApps(places, isSettled)
  const now = useNow()
  const newcomer = useNewcomer(places, isSettled)
  const mac = useMacHere(places)
  const count = sessions.filter(needsPerson).length
  const needs = count === 0 ? "Nothing needs you" : count === 1 ? "1 chat needs you" : `${count} chats need you`
  const column = (title: ReactNode, nothing: ReactNode, chats: Session[], hasAsked = false) => (
    <section data-empty={chats.length === 0 ? "" : undefined}>
      <h2>{title}</h2>
      {chats.length === 0 ? (
        <p>{nothing}</p>
      ) : (
        <div data-part="list">
          <Cards chats={chats} now={now} hasAsked={hasAsked} />
        </div>
      )}
    </section>
  )
  return (
    <div data-slot="overview-page" className="relative flex min-w-0 flex-1">
      <Page untitled>
        {!isThere ? (
          <NotConnected main />
        ) : (
          <div data-slot="overview">
            <div data-overview-body="">
              {newcomer && <FirstStart place={newcomer} />}
              <div data-slot="overview-top">
                <Computers places={places}>{places.length < IN_A_ROW && <NextComputer />}</Computers>
                {apps.length > 0 && <Apps apps={apps} />}
              </div>
              {!newcomer && (
                <div data-slot="overview-chats">
                  {column(
                    // Where there are columns the first one says how many; in one list it is a part like the others.
                    <>
                      <span data-part="count">{needs}</span>
                      <span data-part="part">Needs you</span>
                    </>,
                    count === 0 ? <CheckIcon aria-hidden /> : "In the other columns",
                    waiting,
                    true,
                  )}
                  {column("Working", "Nothing is running", working)}
                  {column("Finished", "Nothing is finished yet", finished)}
                </div>
              )}
            </div>
          </div>
        )}
      </Page>
      {isThere && mac && <AllowMac place={mac} />}
    </div>
  )
}

/** Without the chat that is being started, which would push the others down while all of it leaves. */
function useAsSent(sessions: Session[]): Session[] {
  const starting = useStarting(NEW_CHAT)
  const [before, setBefore] = useState<Set<string>>()
  if (starting && !before) setBefore(new Set(sessions.map(({ id }) => id)))
  if (!starting && before) setBefore(undefined)
  return before ? sessions.filter(({ id }) => before.has(id)) : sessions
}

/** An update to one column need not measure the lists beside it. */
const Cards = memo(
  function Cards({ chats, now, hasAsked }: { chats: Session[]; now: number; hasAsked: boolean }) {
    return (
      <VirtualList
        items={chats.map((session) => ({ id: session.id, session, now, hasAsked }))}
        samples={samples}
        height={(_chat, _width, by) => by.chat}
      >
        {({ id: _id, ...chat }) => <ChatCard {...chat} />}
      </VirtualList>
    )
  },
  (a, b) =>
    a.now === b.now &&
    a.hasAsked === b.hasAsked &&
    a.chats.length === b.chats.length &&
    a.chats.every((chat, i) => chat === b.chats[i]),
)

/** The place of the computer that comes next, with the way to add it. */
function NextComputer() {
  const navigator = useAppNavigator()
  if (useOnlyControlled()) return null
  return (
    <li data-slot="computer">
      <button type="button" data-part="screen" data-empty onClick={() => navigator.openOverlay("computer")}>
        <span>
          <PlusIcon aria-hidden />
          Add a computer
        </span>
      </button>
    </li>
  )
}

/** Where the first chat can start, while no computer has ever had one: the one the person sits at, if it can. */
function useNewcomer(places: Place[], isSettled: boolean): Place | undefined {
  const isControlled = useOnlyControlled()
  const [kept, setKept] = useState<string>()
  const ready = places.filter(({ view }) => view.understood && view.status === "online")
  const isNew = useOfNodes(() => nodes.view().sessions.length === 0)
  // It stays until the page is left: a row that brings an earlier chat here goes to it once it has come.
  const first =
    !isSettled || isControlled
      ? undefined
      : (ready.find((place) => placeKey(place) === kept) ??
        (isNew ? (ready.find(({ isHere }) => isHere) ?? ready[0]) : undefined))
  const key = first && placeKey(first)
  if (key !== kept) setKept(key)
  return first
}

/** The Mac the person sits at, while they see the page. On a phone or an iPad they sit at none. */
function useMacHere(places: Place[]): Place | undefined {
  const { active } = usePage()
  const isWide = useMode() !== "stack"
  if (!active || !isWide) return undefined
  return places.find((place) => place.isHere && isPlaceHeld(place) && place.view.system === "mac")
}

/** The page is seen, and the computers have answered. From then on, until it is left, nothing on it moves. */
function useSettled(isConnecting: boolean): boolean {
  const { active } = usePage()
  const [isLate, setLate] = useState(false)
  useEffect(() => {
    if (!active) return
    const timer = setTimeout(() => setLate(true), ANSWER_MS)
    return () => {
      clearTimeout(timer)
      setLate(false)
    }
  }, [active])
  return active && (isLate || !isConnecting)
}

/** The row of Apps. Each stays where it is once the page is settled. */
function useApps(places: Place[], isSettled: boolean): Offered[] {
  const [kept, setKept] = useState<Offered[]>()
  const now = offeredBy(places)
  // Before the first computer answers there are no chats either that a row would move.
  const hasBegun = kept !== undefined || places.some(({ view }) => view.status === "online")
  const row = isSettled && hasBegun ? rowOf(now, kept) : undefined
  if (row !== kept) setKept(row)
  return row ? refreshed(row, now) : now
}

/** The chats of each column. Who stands where stays so once it is settled: what changes then, changes in its place. */
function useColumns(sessions: Session[], isSettled: boolean) {
  const [kept, setKept] = useState(NOBODY)
  const stands = standsOf(sessions, isSettled ? kept : NOBODY)
  const next = isSettled ? stands : NOBODY
  if (next !== kept) setKept(next)
  return columnsOf(sessions, stands)
}

/** The time, by the minute. */
function useNow(): number {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), MINUTE)
    return () => clearInterval(timer)
  }, [])
  return now
}
