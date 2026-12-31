import type { ByHand, Interrupted, Update } from "@veynode/protocol"
import { atom, useAtomValue } from "jotai"

import { usePlaces } from "../data/node"
import { hasUpdate, newerVersion, type Place, placeKey, tooOld } from "../data/nodes"

/** What came of asking a computer to update. `chats`: those it would break into, so that it did not. */
export type Asked = { isPending: boolean; chats: Interrupted }

/** By the computer. The list, the overview, computer badges and the dialogs show the same. */
export const askedAtom = atom<Record<string, Asked>>({})

/** How far a computer is with its update. Undefined: there is nothing to do. */
export type Step =
  | { is: "found"; next?: string | undefined }
  | { is: "asking" }
  | { is: "coming"; share: number }
  | { is: "starting" }
  /** From here on the person has to do something. */
  | { is: "breaks"; chats: Interrupted }
  | { is: "failed"; why: string; isBack: boolean }
  | { is: "byHand"; how: ByHand | undefined }

export function stepOf(place: Place, asked?: Asked, places?: readonly Place[]): Step | undefined {
  const { view, reach } = place
  const { update } = view
  // It is away for some seconds, and its last word was that it starts. One that stays away is only not connected.
  if (update?.stage === "starting" && (view.status === "online" || reach !== "away")) return { is: "starting" }
  if (!hasUpdate(place, places)) return undefined
  if (!update || update.byHand) return { is: "byHand", how: update?.byHand }
  if (update.stage === "coming") return { is: "coming", share: update.share ?? 0 }
  if (asked?.isPending) return { is: "asking" }
  if (asked && asked.chats.length > 0) return { is: "breaks", chats: asked.chats }
  return update.failed ? { is: "failed", ...update.failed } : { is: "found", next: newerVersion(place, places) }
}

/** Whether it can be told to update. One that would break into chats is asked again, as these may be done by now. */
export const canStart = (step: Step | undefined): boolean => step?.is === "found" || step?.is === "breaks"

export const isUnderWay = (step: Step | undefined): boolean =>
  step?.is === "asking" || step?.is === "coming" || step?.is === "starting"

export const updateStateOf = (step: Step): "busy" | "failed" | "outdated" =>
  isUnderWay(step) ? "busy" : step.is === "failed" ? "failed" : "outdated"

/** What a computer says that has the newest version for it. The Store gets one some days after npm. */
export const upToDate = ({ version, fromStore }: Update): string =>
  `${version} · ${fromStore ? "Newest in the Microsoft Store" : "Up to date"}`

/** What a computer says of its update in a row or status line. */
export function wordsOf({ view }: Place, step: Step): string {
  const { version, fromStore } = view.update ?? {}
  switch (step.is) {
    case "found": {
      const next = step.next ?? view.update?.next
      if (tooOld(view) === "computer") return version && next ? `${version} → ${next}` : "Too old for this page"
      return next ? `${version} → ${next}${fromStore ? " · Ends terminals" : ""}` : "Update available"
    }
    case "asking":
      return "Updating"
    case "coming":
      return `Downloading ${Math.round(step.share * 100)}%`
    case "starting":
      return "Restarting"
    case "breaks":
      return "Agents are at work"
    case "failed":
      return "Update failed"
    case "byHand":
      return tooOld(view) ? "Too old for this page" : "Update by hand"
  }
}

/** Concise status label for badges on computer cards, rows, and tags. */
export function badgeLabelOf(step: Step): string {
  switch (step.is) {
    case "asking":
      return "Updating"
    case "coming":
      return `${Math.round(step.share * 100)}%`
    case "starting":
      return "Restarting"
    case "failed":
      return "Update failed"
    case "found":
    case "breaks":
    case "byHand":
      return "Outdated"
  }
}

/** Read-only update step for a single computer, without allocating a mutation. */
export function useUpdateStep(place: Place | undefined): Step | undefined {
  const places = usePlaces()
  const asked = useAtomValue(askedAtom)
  return place ? stepOf(place, asked[placeKey(place)], places) : undefined
}

/** Read-only step lookup across all computers, without allocating a mutation. */
export function useUpdateSteps(): (place: Place) => Step | undefined {
  const places = usePlaces()
  const asked = useAtomValue(askedAtom)
  return (place) => stepOf(place, asked[placeKey(place)], places)
}
