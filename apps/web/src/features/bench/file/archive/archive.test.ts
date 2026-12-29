import { expect, test } from "bun:test"

import type { Source } from "../../../../data/media"
import { zipOf } from "../../disk/zip"
import { openAtFirst, rowsOf, treeOf } from "./tree"
import { listZip } from "./zip-list"

/** `reads`: what was asked for. */
function sourceOf(bytes: Uint8Array<ArrayBuffer>, step = 1000) {
  const reads: [from: number, bytes: number][] = []
  const source: Source = {
    ...{ key: "", version: "", bytes: bytes.length, step },
    read: async (from, count) => {
      reads.push([from, count])
      return bytes.slice(from, from + count)
    },
  }
  return { source, reads }
}
const packed = async (...paths: string[]) =>
  new Uint8Array(
    await new Blob(
      zipOf(paths.map((path) => ({ path, changed: 0, parts: path.endsWith("/") ? [] : [new Uint8Array(3)] }))),
    ).arrayBuffer(),
  )

test("a zip is listed from its end, with the comment that may be there", async () => {
  const zip = await packed("a/b.txt", "文件.txt", "empty/")
  const comment = new TextEncoder().encode("made by somebody")
  const all = new Uint8Array([...zip, ...comment])
  new DataView(all.buffer).setUint16(zip.length - 2, comment.length, true)
  const found = await listZip(sourceOf(all, 50).source)
  expect(found.map(({ path, bytes }) => [path, bytes])).toEqual([
    ["a/b.txt", 3],
    ["文件.txt", 3],
    ["empty/", 0],
  ])
})

test("of a large zip only the end and its list are read", async () => {
  // A list that is longer than what is read of the end at first.
  const zip = await packed(...Array.from({ length: 2000 }, (_, i) => `folder/${"long".repeat(10)}${i}`))
  const all = new Uint8Array(5_000_000 + zip.length)
  all.set(zip, 5_000_000)
  const view = new DataView(all.buffer)
  view.setUint32(all.length - 6, view.getUint32(all.length - 6, true) + 5_000_000, true)
  const { source, reads } = sourceOf(all, 100_000)
  expect(await listZip(source)).toHaveLength(2000)
  expect(Math.min(...reads.map(([from]) => from))).toBeGreaterThan(5_000_000)
})

test("numbers that do not fit come from the parts for large files", async () => {
  const large = 5 * 2 ** 32
  const entry = new DataView(new ArrayBuffer(46 + 1 + 12))
  entry.setUint32(0, 0x02014b50, true)
  entry.setUint16(28, 1, true)
  entry.setUint16(30, 12, true)
  entry.setUint32(24, 0xffffffff, true)
  entry.setUint8(46, 97)
  entry.setUint16(47, 1, true)
  entry.setUint16(49, 8, true)
  entry.setBigUint64(51, BigInt(large), true)
  const size = entry.byteLength
  const rest = new DataView(new ArrayBuffer(56 + 20 + 22))
  rest.setUint32(0, 0x06064b50, true)
  rest.setBigUint64(40, BigInt(size), true)
  rest.setUint32(56, 0x07064b50, true)
  rest.setBigUint64(56 + 8, BigInt(size), true)
  rest.setUint32(76, 0x06054b50, true)
  rest.setUint32(76 + 12, 0xffffffff, true)
  rest.setUint32(76 + 16, 0xffffffff, true)
  const zip = new Uint8Array([...new Uint8Array(entry.buffer), ...new Uint8Array(rest.buffer)])
  expect(await listZip(sourceOf(zip).source)).toMatchObject([{ path: "a", bytes: large }])
})

test("what is no zip says so", async () => {
  await expect(listZip(sourceOf(new Uint8Array(500)).source)).rejects.toThrow("not a zip")
})

test("folders that a zip does not name are there too, come first, and open when they are pressed", () => {
  const files = ["b.txt", "src/deep/x.ts", "src/a.ts", "a10.txt", "a9.txt"]
  const root = treeOf(files.map((path) => ({ path, bytes: 5, packed: 0, method: 0, at: 0 })))
  expect(rowsOf(root, new Set()).map(({ name }) => name)).toEqual(["src", "a9.txt", "a10.txt", "b.txt"])
  expect(rowsOf(root, new Set(["src"])).map(({ id, depth, bytes }) => [id, depth, bytes])).toEqual([
    ["src", 0, 10],
    ["src/deep", 1, 5],
    ["src/a.ts", 1, 5],
    ["a9.txt", 0, 5],
    ["a10.txt", 0, 5],
    ["b.txt", 0, 5],
  ])
  expect([...openAtFirst(root, files.length)]).toEqual(["src", "src/deep"])
  expect([...openAtFirst(root, 1000)]).toEqual([])
})
