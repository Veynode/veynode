import { useMutation } from "@tanstack/react-query"
import type { Interrupted } from "@veynode/protocol"
import { useAtom } from "jotai"

import { usePlaces } from "../data/node"
import { type Place, placeKey } from "../data/nodes"
import { useAppNavigator } from "../navigation"
import { askedAtom, stepOf } from "./update-state"

export * from "./update-state"

/** Several can be asked at once, and each has its own answer. */
export function useUpdating() {
  const navigator = useAppNavigator()
  const places = usePlaces()
  const [asked, setAsked] = useAtom(askedAtom)
  const note = (place: Place, isPending: boolean, chats: Interrupted = []) =>
    setAsked((before) => ({ ...before, [placeKey(place)]: { isPending, chats } }))
  const { mutateAsync } = useMutation({
    mutationFn: ({ place, anyway }: { place: Place; anyway: boolean }) => place.node.update(anyway),
    onMutate: ({ place }) => note(place, true),
    onSuccess: (chats, { place }) => note(place, false, chats),
    onError: (_, { place }) => note(place, false),
  })
  /** Those that would break into a chat or turned out to need a manual update, and wait for the person. */
  const ask = async (targets: Place[], anyway: boolean): Promise<Place[]> => {
    const answers = await Promise.allSettled(targets.map((place) => mutateAsync({ place, anyway })))
    return targets.filter((place, index) => {
      const answer = answers[index]
      if (answer?.status !== "fulfilled") return false
      return answer.value.length > 0 || place.node.view().update?.byHand !== undefined
    })
  }
  const open = (place: Place) => navigator.openOverlay("update-computer", { param: placeKey(place) })
  /** One computer has a dialog of its own, several are in the list of them. */
  const show = (targets: Place[]) => {
    const [place, ...others] = targets
    if (place && others.length === 0) open(place)
    else if (place) navigator.openOverlay("update")
  }
  return {
    step: (place: Place) => stepOf(place, asked[placeKey(place)], places),
    open,
    show,
    /** `isListed`: the list of them is open already. `inPlace`: this computer's own dialog is open already. */
    start: async (targets: Place[], { anyway = false, isListed = false, inPlace = false } = {}) => {
      // The one the page comes from is last: the way to the others may lead over it, and it goes away for a moment.
      const others = await ask(
        targets.filter(({ id }) => id !== undefined),
        anyway,
      )
      const own = await ask(
        targets.filter(({ id }) => id === undefined),
        anyway,
      )
      const waiting = [...others, ...own]
      if (!inPlace && (waiting.length === 1 || !isListed)) show(waiting)
    },
  }
}
