import { useMutation, useQueryClient } from "@tanstack/react-query"
import type { OverlayComponent } from "@veynode/navigation/react"
import { Button, DialogAnswers, DialogDescription, DialogHeader, DialogTitle, toast } from "@veynode/ui"

import { yoursAt } from "../../data/nodes"
import { nodeMutation } from "../../data/queries"
import { Missing } from "../../shell/Missing"
import { usePlaceOf } from "../../shell/use-place-of"
import { sitesQuery } from "./queries"

/** Asks before the web pages on a computer forget the person. `overlay.param`: which. */
export const ClearWebDataDialog: OverlayComponent = ({ overlay, close }) => {
  const { place, missing } = usePlaceOf(overlay.param)
  const queries = useQueryClient()
  const clear = useMutation({
    ...nodeMutation("web/clear", place?.node),
    onSuccess: () => {
      if (place) queries.setQueryData(sitesQuery(place).queryKey, { sites: [] })
      toast.done("Cookies and site data cleared", { detail: place?.name })
      close()
    },
  })
  if (!place) return <Missing>{missing}</Missing>
  // The person's own browser is theirs to clear.
  const yours = yoursAt(place)
  return (
    <>
      <DialogHeader>
        <DialogTitle className="line-clamp-2 wrap-anywhere">Clear cookies and site data on {place.name}?</DialogTitle>
        <DialogDescription>
          This signs you out of every site in Veynode&apos;s browser there.
          {yours && ` Your ${yours.name} keeps its own.`}
        </DialogDescription>
      </DialogHeader>
      <DialogAnswers>
        <Button variant="destructive" size="lg" busy={clear.isPending} onClick={() => clear.mutate({})}>
          Clear all
        </Button>
      </DialogAnswers>
    </>
  )
}
