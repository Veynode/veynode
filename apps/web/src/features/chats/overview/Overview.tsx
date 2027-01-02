import { useMode, usePage } from "@veynode/navigation/react"
import type { CSSProperties } from "react"

import { useNode, usePlaces } from "../../../data/node"
import { isHeld, isPlaceHeld, type Place } from "../../../data/nodes"
import { COMES, later } from "../../../shell/later"
import { NotConnected } from "../../../shell/NotConnected"
import { Page } from "../../../shell/Page"
import { Computers } from "../../bench/Computers"
import { Board } from "./Board"
import { useCards } from "./use-cards"
import type { First } from "./use-first-computer"
import { useNewcomer } from "./use-newcomer"
import { useSettled } from "./use-settled"
import "./overview.css"

export { Waiting } from "./Waiting"

/** Seldom there: at a Mac that lacks a permission. */
const AllowMac = later(async () => (await import("./AllowMac")).AllowMac, null)
/** Seldom there: until there is a computer. */
const FirstComputer = later(async () => (await import("./FirstComputer")).FirstComputer, <i hidden {...COMES} />)
/** Until the first chat. It is in the place of what is pinned. */
const FirstAgents = later(async () => (await import("./FirstAgents")).FirstAgents, <div className="h-25" {...COMES} />)

/** So many computers are beside each other at most. */
const ACROSS = 4

/**
 * The computers, each with its screen, and what the person pinned, over the composer of New. What needs them is right over
 * the composer (`Waiting`). Until there is a computer the way to the first one is in its place, and until there is a chat
 * its agents are in that of what is pinned. A phone has these over its list, and not
 * this page.
 */
export function Overview(first: First) {
  const isThere = isHeld(useNode())
  const places = usePlaces()
  const isSettled = useSettled(places)
  const board = useCards(places, isSettled, true)
  const newcomer = useNewcomer(places, isSettled)
  const mac = useMacHere(places)
  const across = Math.min(ACROSS, places.length)
  const { adds } = first
  return (
    <div data-slot="overview-page" className="relative flex min-w-0 flex-1">
      <Page untitled>
        {!isThere && !adds ? (
          <NotConnected main />
        ) : (
          <div data-slot="overview">
            <div data-overview-body="">
              <div data-slot="overview-stage" data-adds={adds} style={{ "--across": across } as CSSProperties}>
                {places.length > 0 && <Computers places={places} marked />}
                {adds === "waits" ? null : newcomer && (board.isStart || board.cards.length === 0) ? (
                  <FirstAgents place={newcomer} />
                ) : (
                  <Board places={places} board={board} />
                )}
                {adds && <FirstComputer {...first} />}
              </div>
            </div>
          </div>
        )}
      </Page>
      {isThere && mac && <AllowMac place={mac} />}
    </div>
  )
}

/** The Mac the person sits at, while they see the page. On a phone or an iPad they sit at none. */
function useMacHere(places: Place[]): Place | undefined {
  const { active } = usePage()
  const isWide = useMode() !== "stack"
  if (!active || !isWide) return undefined
  return places.find((place) => place.isHere && isPlaceHeld(place) && place.view.system === "mac")
}
