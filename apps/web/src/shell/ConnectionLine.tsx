import { Spinner } from "@veynode/ui"
import { UnplugIcon } from "lucide-react"
import { useState } from "react"

import type { Place } from "../data/nodes"
import { newsOf, useWayBack } from "./reach"

/**
 * The one line that says a connection went, wherever that is: what is on the page stays, and this comes beside it. It
 * keeps its words while it leaves. `isAll`: of all computers, so none is named. `sends`: a message goes out once it is back.
 */
export function ConnectionLine({
  place,
  isAll = false,
  canTry = true,
  sends = false,
}: {
  place: Place
  isAll?: boolean
  canTry?: boolean
  sends?: boolean
}) {
  // Of the first connection nothing is said elsewhere.
  const isFirst = sends && place.view.status === "connecting"
  const about = newsOf(place, isAll) ?? (isFirst ? "Connecting" : undefined)
  const news = about && sends ? `${about}. Your message waits` : about
  const back = useWayBack(place)
  const [last, setLast] = useState({ news, reach: place.reach })
  if (news !== undefined && news !== last.news) setLast({ news, reach: place.reach })
  const { news: words, reach } = news === undefined ? last : { news, reach: place.reach }
  return (
    <>
      {reach === "reconnecting" || isFirst ? (
        <Spinner className="flex-none" />
      ) : (
        <UnplugIcon className="size-4 flex-none" />
      )}
      <span role="status" className="min-w-0 flex-1 truncate">
        {words}
      </span>
      {back && canTry && (
        // For a finger it is 44px high and reaches out of the line, which stays as it is.
        <button
          type="button"
          className="relative flex-none rounded-sm px-1 font-medium text-foreground pointer-coarse:after:absolute pointer-coarse:after:-inset-x-2 pointer-coarse:after:-inset-y-3"
          onClick={back.act}
        >
          {back.label}
        </button>
      )}
    </>
  )
}
