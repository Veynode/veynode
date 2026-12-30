import { useMutation } from "@tanstack/react-query"
import { NAMED_SPACES_SINCE } from "@veynode/protocol"
import { Button, Spinner } from "@veynode/ui"
import { useAtom } from "jotai"

import type { Place } from "../../data/nodes"
import { useAppNavigator } from "../../navigation"
import { useSessionLink } from "../agents/session-link"
import { newSpaceAtom, SPACE_FORM } from "./new-space"
import type { ChosenFolder } from "./use-folder"

/** Opens a space with nothing in it: what it has is chosen there. Its name and icon are said above. */
export function SessionStart({ place, folder }: { place: Place; folder: ChosenFolder }) {
  const navigator = useAppNavigator()
  const linkTo = useSessionLink()
  const [space, setSpace] = useAtom(newSpaceAtom)
  // An older computer would leave both out.
  const takesBoth = place.view.protocol >= NAMED_SPACES_SINCE
  const { mutate, isPending } = useMutation({
    mutationFn: async () => {
      const title = space.title.trim()
      return place.node.request("session/open_empty", {
        cwd: await folder.settled(),
        ...(takesBoth && { ...(title && { title }), ...(space.icon && { icon: space.icon }) }),
      })
    },
    onMutate: () => navigator.getState().stack.at(-1)?.key,
    // As a terminal does: see `TerminalStart`.
    onSuccess: ({ id }, _params, from) => {
      setSpace({ title: "" })
      if (navigator.getState().stack.at(-1)?.key === from) navigator.navigate(linkTo(id), { replace: true })
    },
  })
  const isAway = place.view.status !== "online" || isPending
  return (
    <form
      id={SPACE_FORM}
      className="flex flex-col"
      onSubmit={(e) => {
        e.preventDefault()
        if (!isAway) mutate()
      }}
    >
      <Button type="submit" size="lg" disabled={isAway}>
        {isPending && <Spinner />}
        Open Space
      </Button>
    </form>
  )
}
