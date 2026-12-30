import { Button } from "@veynode/ui"
import type { ComponentProps } from "react"

import { type Place, showsDesktop } from "../../data/nodes"
import { useScreenTab } from "./global-tabs"

/** Where the person is, there may be no way to press anything on that computer but this. */
export function ShowScreen({
  place,
  ...look
}: { place: Place } & Pick<ComponentProps<typeof Button>, "variant" | "size">) {
  const tab = useScreenTab(place)
  if (!showsDesktop(place) || !tab) return null
  return (
    <Button variant="outline" {...look} disabled={tab.isOpening} onClick={tab.open}>
      Show its screen
    </Button>
  )
}
