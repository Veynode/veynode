import { MOST_GIVEN } from "@veynode/protocol"

import type { Bag } from "../../../data/gives"

/** Some of what is in a folder: a browser gives a hundred at once, and none at the end. */
const some = (reader: FileSystemDirectoryReader) =>
  new Promise<FileSystemEntry[]>((resolve, reject) => reader.readEntries(resolve, reject))
const fileOf = (entry: FileSystemFileEntry) => new Promise<File>((resolve, reject) => entry.file(resolve, reject))

/**
 * What was dropped here from the computer the page is on, with all that is in its folders. Its names are known only
 * now, and only to who asks before the event is over.
 */
export async function bagOf(dropped: DataTransfer): Promise<Bag> {
  const tops = [...dropped.items].flatMap((item) => {
    if (item.kind !== "file") return []
    return [{ entry: item.webkitGetAsEntry(), file: item.getAsFile() }]
  })
  const bag = { items: [] as Bag["items"], files: new Map<string, File>() }
  const add = (path: string, file: File) => {
    bag.items.push({ path, bytes: file.size, changed: Math.max(0, file.lastModified) })
    bag.files.set(path, file)
  }
  const walk = async (entry: FileSystemEntry, path: string): Promise<void> => {
    if (bag.items.length >= MOST_GIVEN) throw new Error("These are too many files at once. Pack them into one first")
    if (entry.isFile) return add(path, await fileOf(entry as FileSystemFileEntry))
    // No browser says when a folder was changed.
    bag.items.push({ path, folder: true, changed: Date.now() })
    const reader = (entry as FileSystemDirectoryEntry).createReader()
    for (;;) {
      // Each call goes on from the one before.
      // oxlint-disable-next-line no-await-in-loop
      const entries = await some(reader)
      if (entries.length === 0) return
      // oxlint-disable-next-line no-await-in-loop
      for (const one of entries) await walk(one, `${path}/${one.name}`)
    }
  }
  for (const { entry, file } of tops)
    // oxlint-disable-next-line no-await-in-loop
    if (entry) await walk(entry, entry.name)
    else if (file) add(file.name, file)
  return bag
}

/** Those that lie side by side, and are not in one of its folders. */
export const topsOf = ({ items }: Bag): string[] => items.map(({ path }) => path).filter((path) => !path.includes("/"))
