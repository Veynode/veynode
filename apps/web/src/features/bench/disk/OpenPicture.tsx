import { createContext, type ReactNode, use } from "react"

import { useAppNavigator } from "../../../navigation"
import { type Place, placeKey } from "../../../data/nodes"

/** The tab that the files are shown in, by its key. */
export const DiskTabContext = createContext("")

/** The picture in a file, as small as there is room for: a press shows it on the whole screen. */
export function OpenPicture({
  place,
  path,
  name,
  children,
}: {
  place: Place
  path: string
  name: string
  children: ReactNode
}) {
  const navigator = useAppNavigator()
  const id = [use(DiskTabContext), placeKey(place), path].join("|")
  return (
    <button
      type="button"
      data-part="open-picture"
      data-picture={id}
      aria-label={`Open the picture: ${name}`}
      // The keys stay with the folder.
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => navigator.openOverlay("disk-picture", { param: id })}
    >
      {children}
    </button>
  )
}
