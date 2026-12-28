import { useMutation } from "@tanstack/react-query"
import type { ByHand, Interrupted, Update } from "@veynode/protocol"
import { atom, useAtom } from "jotai"

import { hasUpdate, type Place, placeKey, tooOld } from "../../data/nodes"
import { useAppNavigator } from "../../navigation"

/** What came of asking a computer to update. `chats`: those it would break into, so that it did not. */
export type Asked = { isPending: boolean; chats: Interrupted }

/** By the computer. The list, the page of a computer and the dialog show the same. */
const askedAtom = atom<Record<string, Asked>>({})

/** How far a computer is with its update. Undefined: there is nothing to do. */
export type Step =
  | { is: "found" }
  | { is: "asking" }
  | { is: "coming"; share: number }
  | { is: "starting" }
  /** From here on the person has to do something. */
  | { is: "breaks"; chats: Interrupted }
  | { is: "failed"; why: string; isBack: boolean }
  | { is: "byHand"; how: ByHand | undefined }

export function stepOf(place: Place, asked?: Asked): Step | undefined {
  const { view, reach } = place
  const { update } = view
  // It is away for some seconds, and its last word was that it starts. One that stays away is only not connected.
  if (update?.stage === "starting" && (view.status === "online" || reach !== "away")) return { is: "starting" }
  if (!hasUpdate(place)) return undefined
  if (!update || update.byHand) return { is: "byHand", how: update?.byHand }
  if (update.stage === "coming") return { is: "coming", share: update.share ?? 0 }
  if (asked?.isPending) return { is: "asking" }
  if (asked && asked.chats.length > 0) return { is: "breaks", chats: asked.chats }
  return update.failed ? { is: "failed", ...update.failed } : { is: "found" }
}

/** Whether it can be told to update. One that would break into chats is asked again, as these may be done by now. */
export const canStart = (step: Step | undefined): boolean => step?.is === "found" || step?.is === "breaks"

export const isUnderWay = (step: Step | undefined): boolean =>
  step?.is === "asking" || step?.is === "coming" || step?.is === "starting"

/** What a computer says that has the newest version for it. The Store gets one some days after npm. */
export const upToDate = ({ version, fromStore }: Update): string =>
  `${version} · ${fromStore ? "Newest in the Microsoft Store" : "Up to date"}`

/** What a computer says of it in its row. */
export function wordsOf({ view }: Place, step: Step): string {
  const { version, next, fromStore } = view.update ?? {}
  switch (step.is) {
    case "found":
      return next ? `${version} → ${next}${fromStore ? " · Ends terminals" : ""}` : "Update available"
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

/** Several can be asked at once, and each has its own answer. */
export function useUpdating() {
  const navigator = useAppNavigator()
  const [asked, setAsked] = useAtom(askedAtom)
  const note = (place: Place, isPending: boolean, chats: Interrupted = []) =>
    setAsked((before) => ({ ...before, [placeKey(place)]: { isPending, chats } }))
  const { mutateAsync } = useMutation({
    mutationFn: ({ place, anyway }: { place: Place; anyway: boolean }) => place.node.update(anyway),
    onMutate: ({ place }) => note(place, true),
    onSuccess: (chats, { place }) => note(place, false, chats),
    onError: (_, { place }) => note(place, false),
  })
  /** Those that would break into a chat, and wait for an answer. What fails is told by a toast. */
  const ask = async (places: Place[], anyway: boolean): Promise<Place[]> => {
    const answers = await Promise.allSettled(places.map((place) => mutateAsync({ place, anyway })))
    return places.filter((_, index) => {
      const answer = answers[index]
      return answer?.status === "fulfilled" && answer.value.length > 0
    })
  }
  /** One computer has a dialog of its own, several are in the list of them. */
  const show = (places: Place[]) => {
    const [place, ...others] = places
    if (place && others.length === 0) navigator.openOverlay("update-computer", { param: placeKey(place) })
    else if (place) navigator.openOverlay("update")
  }
  return {
    step: (place: Place) => stepOf(place, asked[placeKey(place)]),
    show,
    /** `isListed`: the list of them is open already. */
    start: async (places: Place[], { anyway = false, isListed = false } = {}) => {
      // The one the page comes from is last: the way to the others may lead over it, and it goes away for a moment.
      const others = await ask(
        places.filter(({ id }) => id !== undefined),
        anyway,
      )
      const own = await ask(
        places.filter(({ id }) => id === undefined),
        anyway,
      )
      const waiting = [...others, ...own]
      if (waiting.length === 1 || !isListed) show(waiting)
    },
  }
}
