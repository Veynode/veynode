import { type DiskItem, MOST_PIECE } from "@veynode/protocol"
import { keepFile } from "@veynode/ui"
import { atom, getDefaultStore } from "jotai"

import { madeId } from "../../../data/node"
import type { Place } from "../../../data/nodes"
import { holdPage } from "../../../data/page-work"
import { tell } from "../../../shell/tell"
import { typeOfFile } from "../web/file-type"
import { finish } from "./finished"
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
    let done = 0
    const read = async ({ path, version, bytes: size }: DiskItem) => {
      const [top = "", ...rest] = path.split("/")
      const at = [rootOf.get(top)!, ...rest].join("/")
      const parts: Uint8Array<ArrayBuffer>[] = []
      for (let from = 0; from < size;) {
        stopping.signal.throwIfAborted()
        const which = { path: at, version, from, bytes: Math.min(MOST_PIECE, size - from) }
        const part = await node.piece(which)
        if (part.length === 0) throw new Error(`${nameOf(path)} was changed while it was copied`)
        parts.push(part)
        from += part.length
        change({ done: (done += part.length) })
      }
      return parts
    }
    const [first] = kept
    const isOne = kept.length === 1 && first!.is === "file"
    const name = isOne
      ? nameOf(first!.path)
      : `${nameOf(paths.length === 1 ? paths[0]! : (parentOf(paths[0]!) ?? ""))}.zip`
    let parts: Uint8Array<ArrayBuffer>[]
    if (isOne) parts = await read(first!)
    else {
      const entries = []
      for (const item of kept)
        entries.push({
          path: item.is === "folder" ? `${item.path}/` : item.path,
          changed: item.changed,
          parts: item.is === "folder" ? [] : await read(item),
        })
      parts = zipOf(entries)
    }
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
