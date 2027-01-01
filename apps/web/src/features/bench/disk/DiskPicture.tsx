import { useQueries, useQuery } from "@tanstack/react-query"
import type { OverlayComponent } from "@veynode/navigation/react"
import { PictureViewer, Spinner, type ViewerPicture } from "@veynode/ui"

import { nodes, useAnySession, usePlaces } from "../../../data/node"
import { unsent } from "../../../data/unsent"
import { useAppNavigator } from "../../../navigation"
import { srcOf } from "../file/FilePicture"
import { tabIn } from "../tab-menu"
import { aboutIn, diskParam } from "./dialogs"
import { LARGE } from "./Preview"
import { PICTURE } from "./where"
import { lookQuery } from "./queries"
import { useListed } from "./shown"
import { childOf, nameOf, parentOf } from "./where"

/** A picture of any folder on the whole screen, and a swipe away those beside it. About the same as the dialogs. */
export const DiskPictureOverlay: OverlayComponent = ({ overlay, close, closing, onGone }) => {
  usePlaces()
  const navigator = useAppNavigator()
  const id = overlay.param ?? ""
  const { tab, spot, place } = aboutIn(id)
  const { sessionId } = tabIn(tab)
  const session = useAnySession(sessionId)
  const { on, path } = spot
  const folder = parentOf(path) ?? "/"
  // Without a computer nothing is asked, whichever stands for it.
  const at = place ?? nodes.of(sessionId)
  const ask = place ? {} : { enabled: false }
  const { data: listed, entries, error: gone } = useListed(at, folder, tab)
  // What is in a folder that is opened in place is not beside it.
  const files = entries.filter(({ name, folder: isFolder }) => !isFolder && !name.includes("/"))
  const own = files.find(({ name }) => childOf(folder, name) === path)
  const beside = files.filter((one) => one === own || PICTURE.test(one.name))
  const now = own ? beside.indexOf(own) : -1
  const changed = own?.changed ?? 0
  const known = own ? ask : { enabled: false }
  const { data: copy, error } = useQuery({ ...lookQuery(at, path, changed, LARGE), ...known })
  const { data: whole } = useQuery({ ...lookQuery(at, path, changed), ...known })
  // The two beside it come in with a swipe. One that is only in the cloud is not brought from there for that.
  const near = [beside[now - 1], beside[now + 1]].filter((one) => one !== undefined && !one.away)
  const copies = useQueries({
    queries: near.map((one) => ({ ...lookQuery(at, childOf(folder, one!.name), one!.changed, LARGE), ...known })),
  })
  const picture = whole?.kind === "picture" ? whole : copy?.kind === "picture" ? copy : undefined
  const size = copy?.kind === "picture" ? copy.of : undefined
  const pictures = beside.flatMap((one): ViewerPicture[] => {
    const its = { id: diskParam(tab, { on, path: childOf(folder, one.name) }), alt: one.name, name: one.name }
    if (one === own) {
      // Of some, such as those of a camera, there is only what the computer makes of them.
      if (picture) return [{ ...its, src: srcOf(picture), isCopy: picture !== whole && whole === undefined, ...size }]
      return copy || error ? [] : [{ ...its, src: undefined }]
    }
    const { data, isError } = copies[near.indexOf(one)] ?? {}
    if (data?.kind === "picture") return [{ ...its, src: srcOf(data), isCopy: true, ...data.of }]
    return [{ ...its, src: data || isError ? null : undefined, isCopy: true }]
  })
  const add = (file: File, from: DOMRect) => unsent.addMade(sessionId, file, from)
  // A session that is a terminal has nobody to tell.
  const isTalk = session?.agent !== undefined
  const why = place ? (gone ?? error)?.message : "This computer is not connected"
  return (
    <PictureViewer
      pictures={pictures}
      first={id}
      empty={why ?? (listed && (!own || copy) ? `${nameOf(path)} cannot be shown` : <Spinner />)}
      // A quick look comes last, and is over the folder.
      thumbOf={(one) =>
        [...document.querySelectorAll<HTMLElement>(`[data-picture="${CSS.escape(one)}"]`)]
          .map((button) => button.querySelector("img"))
          .findLast((img) => img && img.offsetWidth > 0)
      }
      onTurn={(to) => navigator.openOverlay("disk-picture", { param: to, replace: true })}
      onAdd={isTalk ? add : undefined}
      marked={isTalk ? { word: "Add to Context", take: (file, _, from) => add(file, from) } : undefined}
      onClose={close}
      closing={closing}
      onGone={onGone}
    />
  )
}
