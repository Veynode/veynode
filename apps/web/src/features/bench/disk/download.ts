import { BYTES_ASIDE_SINCE } from "@veynode/protocol"
import { keepFile } from "@veynode/ui"
import { atom, getDefaultStore } from "jotai"

import { madeId } from "../../../data/node"
import type { Place } from "../../../data/nodes"
import { holdPage } from "../../../data/page-work"
import { tell } from "../../../shell/tell"
import { typeOfFile } from "../web/file-type"
import { finish } from "./finished"
import { AT_ONCE, readPieces } from "./pieces"
import { nameOf, parentOf, thingsOf } from "./where"
import { MOST_ZIPPED, zipOf } from "./zip"

/** What comes to this browser. `bytes` undefined: it is still looked what there is. */
export type Download = {
  id: string
  paths: string[]
  done: number
  bytes: number | undefined
  stop: () => void
}
const store = getDefaultStore()
export const downloadsAtom = atom<Download[]>([])

/** The page holds all of it until it is there. */
const MOST = 2 * 1024 ** 3

/** Whether this page is open where Veynode does not run, and so has no folder that files could be copied to. */
export const canDownload = (places: Place[]): boolean => !places.some(({ isHere }) => isHere)

/** Has the browser save files of a computer: one as it is, and more of them, or a folder, packed into one. */
export async function download(place: Place, paths: string[]): Promise<void> {
  const { node } = place
  const stopping = new AbortController()
  const mine: Download = { id: madeId(), paths, done: 0, bytes: undefined, stop: () => stopping.abort() }
  const change = (to: Partial<Download>) =>
    store.set(downloadsAtom, (all) => all.map((one) => (one.id === mine.id ? { ...one, ...to } : one)))
  store.set(downloadsAtom, (all) => [...all, mine])
  const letGo = holdPage()
  try {
    const rootOf = new Map(paths.map((path) => [nameOf(path), path]))
    if (rootOf.size < paths.length) throw new Error("Two of these have the same name. Download them one by one")
    const { items } = await node.request("disk/walk", { paths })
    // A link leads nowhere on another computer.
    const kept = items.filter(({ is }) => is !== "link")
    const bytes = kept.reduce((sum, item) => sum + item.bytes, 0)
    if (bytes > MOST) throw new Error("A browser can only get 2 GB at once. Veynode on this computer has no such limit")
    if (kept.length === 0) throw new Error("There is no file in this")
    if (kept.length > MOST_ZIPPED) throw new Error("These are too many files at once. Pack them into one first")
    change({ bytes })
    const [first] = kept
    const isOne = kept.length === 1 && first!.is === "file"
    const name = isOne
      ? nameOf(first!.path)
      : `${nameOf(paths.length === 1 ? paths[0]! : (parentOf(paths[0]!) ?? ""))}.zip`
    const files = kept.filter(({ is }) => is === "file")
    let done = 0
    const read = await readPieces(
      files,
      ({ path, version }, from, bytes) => {
        const [top = "", ...rest] = path.split("/")
        return node.piece({ path: [rootOf.get(top)!, ...rest].join("/"), version, from, bytes })
      },
      // One from before sends them among all else, which more of them would hold up longer.
      node.view().protocol >= BYTES_ASIDE_SINCE ? AT_ONCE : 1,
      stopping.signal,
      (came) => change({ done: (done += came) }),
    )
    const partsOf = new Map(files.map((file, at) => [file, read[at]!]))
    const parts = isOne
      ? read[0]!
      : zipOf(
          kept.map((item) => ({
            path: item.is === "folder" ? `${item.path}/` : item.path,
            changed: item.changed,
            parts: partsOf.get(item) ?? [],
          })),
        )
    stopping.signal.throwIfAborted()
    await keepFile(new File(parts, name, { type: typeOfFile(name) }))
    finish({
      id: mine.id,
      says: `Downloaded ${thingsOf(paths)}`,
      detail: name,
      sticker: paths.length > 1 ? "cards" : "doc",
    })
  } catch (error) {
    if (!stopping.signal.aborted) tell(error as Error)
  } finally {
    letGo()
    store.set(downloadsAtom, (all) => all.filter(({ id }) => id !== mine.id))
  }
}
