import { useMode, usePage } from "@veynode/navigation/react"
import { type CSSProperties, useState } from "react"

import { nodes, useNode, useOfNodes, usePlaces } from "../../../data/node"
import { isHeld, isPlaceHeld, type Place, placeKey } from "../../../data/nodes"
import { useOnlyControlled } from "../../../shell/account"
import { later } from "../../../shell/later"
import { NotConnected } from "../../../shell/NotConnected"
import { Page } from "../../../shell/Page"
import { Computers } from "../../bench/Computers"
import { AddApps, Apps } from "./Apps"
import { useApps, useSettled } from "./use-apps"
import "./overview.css"

export { Waiting } from "./Waiting"

/** Seldom there: at a Mac that lacks a permission. */
const AllowMac = later(async () => (await import("./AllowMac")).AllowMac, null)
/** Seldom there: until the first chat. */
const FirstStart = later(async () => (await import("./FirstStart")).FirstStart, null)

/** So many computers are beside each other, and no fewer have their places there: one alone is not as wide as the page. */
const ACROSS = { most: 4, least: 2 }

/**
 * The computers, each with its screen, and the Apps the person pinned, over the composer of New. What the chats do is in the list beside
 * it, and what needs the person right over the composer (`Waiting`). A phone has these over its list, and not this page.
 */
export function Overview() {
  const isThere = isHeld(useNode())
  const places = usePlaces()
  const isSettled = useSettled(places)
  const apps = useApps(places, isSettled)
  const newcomer = useNewcomer(places, isSettled)
  const mac = useMacHere(places)
  const across = Math.max(ACROSS.least, Math.min(ACROSS.most, places.length))
  return (
    <div data-slot="overview-page" className="relative flex min-w-0 flex-1">
      <Page untitled>
        {!isThere ? (
          <NotConnected main />
        ) : (
          <div data-slot="overview">
            <div data-overview-body="">
              {newcomer && <FirstStart place={newcomer} />}
              <div data-slot="overview-stage" style={{ "--across": across } as CSSProperties}>
                <Computers places={places} marked />
                <Apps apps={apps}>
                  <AddApps />
                </Apps>
              </div>
            </div>
          </div>
        )}
      </Page>
      {isThere && mac && <AllowMac place={mac} />}
    </div>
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
