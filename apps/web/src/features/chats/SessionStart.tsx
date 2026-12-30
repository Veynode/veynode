import { useMutation } from "@tanstack/react-query"
import { Button, Spinner } from "@veynode/ui"

import type { Place } from "../../data/nodes"
import { useAppNavigator } from "../../navigation"
import { useSessionLink } from "../agents/session-link"
import type { ChosenFolder } from "./use-folder"

/** Opens a session with nothing in it: what it has is chosen there. */
export function SessionStart({ place, folder }: { place: Place; folder: ChosenFolder }) {
  const navigator = useAppNavigator()
  const linkTo = useSessionLink()
  const { mutate, isPending } = useMutation({
    mutationFn: async () => place.node.request("session/open_empty", { cwd: await folder.settled() }),
    onMutate: () => navigator.getState().stack.at(-1)?.key,
    // As a terminal does: see `TerminalStart`.
    onSuccess: ({ id }, _params, from) => {
      if (navigator.getState().stack.at(-1)?.key === from) navigator.navigate(linkTo(id), { replace: true })
    },
  })
  return (
    <div className="flex justify-center">
      <Button size="lg" disabled={place.view.status !== "online" || isPending} onClick={() => mutate()}>
        {isPending && <Spinner />}
        Open Session
      </Button>
    </div>
  )
}
