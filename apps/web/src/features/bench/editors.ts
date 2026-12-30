import { useMutation, useQuery } from "@tanstack/react-query"
import { type EditorProgram, EDITORS_SINCE } from "@veynode/protocol"
import { useIsMobile } from "@veynode/ui"
import { useAtom } from "jotai"

import { type Place, placeKey } from "../../data/nodes"
import { nodeMutation } from "../../data/queries"
import { savedAtom } from "../../shell/use-saved"

/** The one that was used last. */
const lastAtom = savedAtom("editor", (saved) => (typeof saved === "string" ? saved : ""))

/**
 * The editors of a computer, the one used last first, and what opens a file or a folder there in one of them. None on
 * a phone, where nobody sits at that computer. `on`: which computer, where it is not this one.
 */
export function useEditors(place: Place): {
  editors: EditorProgram[]
  on: string
  openIn: (id: string, path: string) => void
} {
  const phone = useIsMobile()
  const [last, setLast] = useAtom(lastAtom)
  const { data = [] } = useQuery({
    queryKey: ["editors", placeKey(place)],
    queryFn: () => place.node.request("editor/programs", {}),
    enabled: !phone && place.view.status === "online" && place.view.protocol >= EDITORS_SINCE,
    staleTime: 60_000,
  })
  const { mutate } = useMutation(nodeMutation("editor/open", place.node))
  return {
    editors: phone ? [] : data.toSorted((a, b) => Number(b.id === last) - Number(a.id === last)),
    on: place.isHere ? "" : ` on ${place.name}`,
    openIn: (id, path) => {
      setLast(id)
      mutate({ id, path })
    },
  }
}
