import { readFrom, type Source } from "../../../../data/media"

const END = 0x06054b50
const LARGE_END = 0x06064b50
const LARGE_END_AT = 0x07064b50
const ENTRY = 0x02014b50
/** The end of a zip without the comment that may follow, and the longest comment. */
const END_SIZE = 22
const MOST_COMMENT = 0xffff
/** Before the end, where the end of a large zip is. */
const LARGE_AT_SIZE = 20
const LARGE_END_SIZE = 56
/** What says that a number did not fit, and is in the part for large ones. */
const NONE = 0xffffffff
/** Its names are in UTF-8. */
const UTF8 = 0x0800

/** `at`: where it is in the zip. `packed`: so many bytes it has there. A folder has a path that ends with `/`. */
export type Packed = { path: string; bytes: number; packed: number; method: number; at: number }

const viewOf = (bytes: Uint8Array) => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
const largeAt = (view: DataView, at: number) => Number(view.getBigUint64(at, true))

/** Where the end begins in these last bytes of a zip. Undefined: this is none. */
function endIn(tail: Uint8Array): number | undefined {
  const view = viewOf(tail)
  for (let at = tail.length - END_SIZE; at >= 0; at--) if (view.getUint32(at, true) === END) return at
  return undefined
}

/** Older programs wrote names as their computer did, and did not say so. */
function nameIn(bytes: Uint8Array, flags: number): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes)
  } catch {
    const isChinese = (flags & UTF8) === 0 && navigator.language.startsWith("zh")
    return new TextDecoder(isChinese ? "gb18030" : "windows-1252").decode(bytes)
  }
}

/** What the list at the end of a zip says is in it. */
function entriesIn(list: Uint8Array): Packed[] {
  const view = viewOf(list)
  const entries: Packed[] = []
  for (let from = 0; from + 46 <= list.length && view.getUint32(from, true) === ENTRY;) {
    const [name, extra, comment] = [28, 30, 32].map((at) => view.getUint16(from + at, true)) as [number, number, number]
    const entry: Packed = {
      path: nameIn(list.subarray(from + 46, from + 46 + name), view.getUint16(from + 8, true)).replaceAll("\\", "/"),
      method: view.getUint16(from + 10, true),
      packed: view.getUint32(from + 20, true),
      bytes: view.getUint32(from + 24, true),
      at: view.getUint32(from + 42, true),
    }
    const end = from + 46 + name + extra
    for (let at = from + 46 + name; at + 4 <= end; at += 4 + view.getUint16(at + 2, true)) {
      if (view.getUint16(at, true) !== 1) continue
      // Only those that did not fit are here, in this order.
      let next = at + 4
      for (const what of ["bytes", "packed", "at"] as const)
        if (entry[what] === NONE && next + 8 <= end) {
          entry[what] = largeAt(view, next)
          next += 8
        }
    }
    entries.push(entry)
    from = end + comment
  }
  return entries
}

/** A longer list no page goes through. */
const MOST_LIST = 32 * 1024 * 1024

/** What is in a zip, of which only the end is read. */
export async function listZip(source: Source, signal?: AbortSignal): Promise<Packed[]> {
  const size = Math.min(source.bytes, LARGE_AT_SIZE + END_SIZE + MOST_COMMENT)
  const start = source.bytes - size
  const tail = await readFrom(source, start, size, signal)
  const end = endIn(tail)
  if (end === undefined) throw new Error("This is not a zip, or not all of it")
  const view = viewOf(tail)
  let [length, at] = [view.getUint32(end + 12, true), view.getUint32(end + 16, true)]
  const large = end - LARGE_AT_SIZE
  if (large >= 0 && view.getUint32(large, true) === LARGE_END_AT) {
    const more = viewOf(await readFrom(source, largeAt(view, large + 8), LARGE_END_SIZE, signal))
    if (more.getUint32(0, true) === LARGE_END) [length, at] = [largeAt(more, 40), largeAt(more, 48)]
  }
  if (length > MOST_LIST) throw new Error("There are too many files in this to show")
  if (at + length > source.bytes) throw new Error("This is not a zip, or not all of it")
  if (at >= start) return entriesIn(tail.subarray(at - start, at - start + length))
  return entriesIn(await readFrom(source, at, length, signal))
}
