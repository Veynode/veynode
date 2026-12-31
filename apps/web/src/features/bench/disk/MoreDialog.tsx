import type { OverlayComponent } from "@veynode/navigation/react"
import { isArchive } from "@veynode/protocol"
import { Action, Actions, DialogHeader, DialogTitle } from "@veynode/ui"
import { DownloadIcon, FileArchiveIcon, StarIcon } from "lucide-react"

import { useNodes } from "../../../data/node"
import type { Place } from "../../../data/nodes"
import { useChosen } from "./chosen"
import { aboutIn } from "./dialogs"
import { canDownload, download } from "./download"
import { compress, extract, setFavorite } from "./file-actions"
import { useListed } from "./shown"
import { childOf, type Spot, thingsOf, topsOf } from "./where"

/** On a phone: what else can be done with what is chosen, for which the foot has no room. */
export const DiskMoreDialog: OverlayComponent = ({ overlay, close }) => {
  useNodes()
  const { tab, spot, place } = aboutIn(overlay.param)
  return place ? <More tab={tab} spot={spot} place={place} close={close} /> : null
}

function More({ tab, spot, place, close }: { tab: string; spot: Spot; place: Place; close: () => void }) {
  const { places } = useNodes()
  const [{ names }] = useChosen(tab, `${spot.on} ${spot.path}`)
  const { entries } = useListed(place, spot.path, tab)
  const paths = topsOf(names).map((name) => childOf(spot.path, name))
  const only = names.length === 1 ? entries.find((one) => one.name === names[0]) : undefined
  const path = only && childOf(spot.path, only.name)
  const isFavorite = path !== undefined && place.view.config.favorites.includes(path)
  const done = (work: () => unknown) => () => {
    close()
    void work()
  }
  return (
    <>
      <DialogHeader>
        <DialogTitle className="truncate">{thingsOf(paths)}</DialogTitle>
      </DialogHeader>
      <Actions>
        {canDownload(places) && (
          <Action icon={<DownloadIcon />} name="Download" onClick={done(() => download(place, paths))} />
        )}
        {only && !only.folder && isArchive(only.name) && (
          <Action icon={<FileArchiveIcon />} name="Extract" onClick={done(() => extract(place, path!))} />
        )}
        <Action icon={<FileArchiveIcon />} name="Compress" onClick={done(() => compress(place, paths))} />
        {only?.folder && (
          <Action
            icon={<StarIcon />}
            name={isFavorite ? "Remove from Favorites" : "Add to Favorites"}
            onClick={done(() => setFavorite(place, path!, !isFavorite))}
          />
        )}
      </Actions>
    </>
  )
}
