import { useMode } from "@veynode/navigation/react"
import { SidebarContent, SidebarGroup, SidebarMenu, Sticker } from "@veynode/ui"
import { useAtomValue, useSetAtom } from "jotai"
import { useEffect, useRef, useState } from "react"

import { usePageIsOld } from "../../data/new-page"
import { nodes, useNode, useOfNodes, usePlaces } from "../../data/node"
import { hasUpdate, tooOld } from "../../data/nodes"
import { useAppNavigator } from "../../navigation"
import { unsavedCode } from "../../shell/account"
import { computerUsers } from "../../shell/computer-use"
import { installOffered } from "../../shell/install"
import { hasMouse } from "../../shell/keys-free"
import { COMES, later } from "../../shell/later"
import { NavRow } from "../../shell/NavRow"
import { writesAtOnceAtom } from "../../shell/new-chat"
import { newsOf } from "../../shell/reach"
import { hasScheduled, useScheduledMark } from "../../shell/scheduled"
import { StartVeynode, useNeverStarted } from "../../shell/never-started"
import { SessionListSkeleton } from "../agents/SessionListSkeleton"
import { GlobalRow } from "../bench/GlobalRow"
import { MOVED_TO } from "../../data/hosted"
import { movedSeen } from "./moved-seen"
import { useFirstComputer } from "./overview/use-first-computer"
import { phoneOffered } from "./phone-offered"
import { useDeepFoot } from "./use-deep-foot"
import { useSideStrip } from "./use-side-strip"
import "./chats.css"

const CARD_COMES = <i hidden {...COMES} />

/** With what a long list needs, which the first script has no room for. */
const getSessionList = async () => (await import("../agents/SessionList")).SessionList
const SessionList = later(getSessionList, <SessionListSkeleton />)
/** The same with what else is pinned. */
const getPhoneList = async () => (await import("./overview/PhoneList")).PhoneList
const PhoneList = later(getPhoneList, <SessionListSkeleton />)

const PhoneWaiting = later(async () => (await import("./overview/PhoneWaiting")).PhoneWaiting, null)

/** Seldom there: until the first chat, and before that until the first computer. */
const PhoneFirst = later(async () => (await import("./overview/PhoneFirst")).PhoneFirst, CARD_COMES)
const FirstComputer = later(async () => (await import("./overview/FirstComputer")).FirstComputer, CARD_COMES)
const NoComputer = later(async () => (await import("./NoComputer")).NoComputer, CARD_COMES)

/** Shown at the top of the list on a phone; wide screens show it in Overview. */
const getComputers = async () => (await import("../bench/Computers")).Computers
const Computers = later(getComputers, null)
/** Seldom there. */
const UsedComputers = later(async () => (await import("./UsedComputers")).UsedComputers, null)

const CodeNotice = later(async () => (await import("./CodeNotice")).CodeNotice, CARD_COMES)
/** Counts what runs. Until then its place is there. */
const RunningRow = later(async () => (await import("./RunningRow")).RunningRow, <li className="h-8" {...COMES} />)

const InstallNotice = later(async () => (await import("./InstallNotice")).InstallNotice, CARD_COMES)
const LostNotice = later(async () => (await import("./LostNotice")).LostNotice, CARD_COMES)
const MovedNotice = later(async () => (await import("./MovedNotice")).MovedNotice, CARD_COMES)
const PhoneNotice = later(async () => (await import("./PhoneNotice")).PhoneNotice, CARD_COMES)
const UpdateNotice = later(async () => (await import("./UpdateNotice")).UpdateNotice, CARD_COMES)

/**
 * The app's list: the sidebar on a wide screen, the first page on a phone. A wide screen has Search with the icons of
 * Marketplace and Settings beside it, then the rows New, Tabs, Running and Scheduled, then the conversations.
 * On a phone New, Search, Tabs and Settings float over the foot of the list, in reach of the thumb: Running, Scheduled
 * and Marketplace are at the top of Settings there. What New has over the composer on a wide screen is here on a phone:
 * the computers over the list, and what an agent asks over its foot.
 */
export function ChatsPage() {
  const navigator = useAppNavigator()
  const setWritesAtOnce = useSetAtom(writesAtOnceAtom)
  const { status } = useNode()
  const places = usePlaces()
  const hasNone = places.length === 0
  const first = useFirstComputer(places)
  const hasChats = useOfNodes(() => nodes.view().sessions.length > 0)
  const saysWhatRuns = useOfNodes(() => nodes.view().live.some(({ view }) => view.running !== undefined))
  const pageIsOld = usePageIsOld()
  const hasUpdates = pageIsOld || places.some((place) => hasUpdate(place, places))
  const wasOffered = useAtomValue(phoneOffered)
  const wasInstallOffered = useAtomValue(installOffered)
  const isMoved = !useAtomValue(movedSeen) && MOVED_TO !== undefined
  const isUnsaved = useAtomValue(unsavedCode) !== undefined
  // On a wide screen the page beside the list says it.
  const phone = useMode() === "stack"
  // While the computers say what is in it, not after.
  useEffect(() => {
    void (phone ? getPhoneList() : getSessionList()).catch(() => {})
    if (phone) void getComputers().catch(() => {})
  }, [phone])
  // There the page beside the list has the way to the first computer, and sees it to its end.
  const adds = phone ? first.adds : hasNone ? "waits" : undefined
  const [probe, deep] = useDeepFoot()
  const list = useRef<HTMLDivElement>(null)
  const [sides, side] = useSideStrip()
  // The icons are in a capsule: over a deep foot, or standing in a strip at a side.
  const capsule = phone && (deep || side !== undefined)
  const start = useNeverStarted() && phone
  // Also while only another computer has not said yet what it has.
  const coming =
    status === "connecting" ||
    (status === "online" && places.some(({ view }) => view.status === "connecting")) ||
    places.some(({ reach }) => reach === "lapse" || reach === "reconnecting")
  // Once it was told that there are none, a connection that breaks for a moment changes nothing.
  const [knowsNone, setKnowsNone] = useState(false)
  const toldNone = !hasNone && !hasChats && (knowsNone || (status === "online" && !coming))
  if (toldNone !== knowsNone) setKnowsNone(toldNone)
  // The chats are in the list as they were last. That one computer of several is away, New and its chats say.
  const offline = places.every(({ view }) => view.status !== "online" && view.status !== "connecting")
  const lost = offline
    ? (places.find(({ reach }) => reach === "lapse" || reach === "reconnecting") ??
      places.find(({ view }) => tooOld(view) === "page") ??
      places[0])
    : undefined
  const scheduled = useScheduledMark()
  const pages = (
    <SidebarMenu data-glass-rim={capsule || undefined}>
      {phone ? (
        <>
          <NavRow page="/new" to={navigator.href("/new")} icon={<Sticker kind="newChat" size={24} />} label="New" />
          <NavRow overlay="search" icon={<Sticker kind="search" size={24} />} label="Search" />
          <GlobalRow />
        </>
      ) : (
        <>
          <li className="mb-2">
            <ul className="flex gap-1">
              <NavRow look="wide" overlay="search" icon={<Sticker kind="search" size={24} />} label="Search" />
              <NavRow look="icon" overlay="store" icon={<Sticker kind="store" size={24} />} label="Marketplace" />
              <NavRow
                look="icon"
                page="/settings"
                to={navigator.href("/settings")}
                overlay="settings"
                icon={<Sticker kind="gear" size={24} />}
                label="Settings"
              />
            </ul>
          </li>
          <NavRow
            page="/new"
            to={navigator.href("/new")}
            // On a screen that is touched the keyboard would cover what is there.
            onPress={() => hasMouse() && setWritesAtOnce(true)}
            icon={<Sticker kind="newChat" size={24} />}
            label="New"
          />
          {!hasNone && <GlobalRow />}
          {saysWhatRuns && <RunningRow />}
          {hasScheduled(places) && (
            <NavRow
              page="/scheduled"
              to={navigator.href("/scheduled")}
              icon={<Sticker kind="calendar" size={24} />}
              label="Scheduled"
              mark={scheduled}
            />
          )}
        </>
      )}
      {phone && (
        <NavRow
          page="/settings"
          to={navigator.href("/settings")}
          overlay="settings"
          icon={<Sticker kind="gear" size={24} />}
          label="Settings"
          mark={scheduled}
        />
      )}
    </SidebarMenu>
  )
  return (
    <div
      data-slot="chats-page"
      data-floats={phone || undefined}
      data-capsule={capsule || undefined}
      data-side={phone ? side : undefined}
      className="contents"
    >
      {/* The first row sits level with the title of the page beside it. */}
      <SidebarContent
        ref={list}
        className="pt-(--head) pb-(--foot) md:scroll-fade-t md:[--scroll-fade-reveal:1.5rem] md:[--scroll-fade-t-size:1.5rem]"
      >
        {!phone && <SidebarGroup className="pt-1.5">{pages}</SidebarGroup>}
        {phone && !start && (
          <div data-slot="phone-top" data-adds={adds}>
            {!hasNone && <Computers places={places} marked />}
            {adds && <FirstComputer {...first} />}
          </div>
        )}
        {adds === "waits" ? null : hasChats ? (
          phone ? (
            <PhoneList />
          ) : (
            <SessionList />
          )
        ) : start ? (
          <StartVeynode />
        ) : coming && !knowsNone ? (
          <SessionListSkeleton />
        ) : phone ? (
          <PhoneFirst places={places} lost={lost} isOffline={offline} />
        ) : (
          <p className="grid flex-middle place-items-center text-sm whitespace-nowrap text-muted-foreground">
            {offline ? ((lost && newsOf(lost, true)) ?? "Not connected") : "No chats yet"}
          </p>
        )}
      </SidebarContent>
      {phone && !start && <PhoneWaiting list={list} />}
      {places.some((place) => computerUsers(place).length > 0) && <UsedComputers />}
      {hasUpdates && <UpdateNotice />}
      {/* One card at a time. */}
      {!hasUpdates && isMoved && !start && status === "online" && <MovedNotice isPhone={phone} />}
      {!hasUpdates && !isMoved && !phone && isUnsaved && status === "online" && <CodeNotice />}
      {!hasUpdates && !isMoved && !phone && !isUnsaved && !wasOffered && status === "online" && <PhoneNotice />}
      {!hasUpdates && !isMoved && phone && !wasInstallOffered && !start && status === "online" && <InstallNotice />}
      {/* One that is too old has the notice above. */}
      {lost && hasChats && tooOld(lost.view) !== "computer" && <LostNotice place={lost} canTry={phone} />}
      {hasNone && <NoComputer />}
      {phone && adds !== "waits" && (
        <nav data-slot="dock" data-rises={adds ? "" : undefined}>
          <i ref={probe} aria-hidden />
          <i ref={sides} data-part="sides" aria-hidden />
          {pages}
        </nav>
      )}
    </div>
  )
}
