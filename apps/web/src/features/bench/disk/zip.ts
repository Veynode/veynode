type Bytes = Uint8Array<ArrayBuffer>
type Entry = { path: string; changed: number; parts: Bytes[] }

const TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let bit = 0; bit < 8; bit++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1
  return c
})
function checkOf(parts: Bytes[]): number {
  let check = -1
  for (const part of parts) for (const byte of part) check = (check >>> 8) ^ TABLE[(check ^ byte) & 0xff]!
  return ~check >>> 0
}

/** As MS-DOS had it: two seconds are the least, and there is nothing before 1980. */
function timeOf(changed: number): number {
  const at = new Date(Math.max(changed, Date.UTC(1980, 0, 2)))
  const day = ((at.getFullYear() - 1980) << 9) | ((at.getMonth() + 1) << 5) | at.getDate()
  return ((day << 16) | (at.getHours() << 11) | (at.getMinutes() << 5) | (at.getSeconds() >> 1)) >>> 0
}

/** More files than this, or 4 GB, would need another format. */
export const MOST_ZIPPED = 0xfffe

/** Files packed into one, and not made smaller. A folder has a path that ends with `/`. */
export function zipOf(entries: Entry[]): Bytes[] {
  const all: Bytes[] = []
  const list: Bytes[] = []
  let at = 0
  const push = (part: Bytes) => {
    all.push(part)
    at += part.length
  }
  for (const { path, changed, parts } of entries) {
    const name = new TextEncoder().encode(path)
    const size = parts.reduce((sum, { length }) => sum + length, 0)
    // What both heads have: the version, that names are UTF-8, that it is only stored, and what is in it.
    const about = new DataView(new ArrayBuffer(26))
    about.setUint16(0, 20, true)
    about.setUint16(2, 0x0800, true)
    about.setUint32(6, timeOf(changed), true)
    about.setUint32(10, checkOf(parts), true)
    about.setUint32(14, size, true)
    about.setUint32(18, size, true)
    about.setUint16(22, name.length, true)
    const shared = new Uint8Array(about.buffer)
    const listed = new Uint8Array(46 + name.length)
    const view = new DataView(listed.buffer)
    view.setUint32(0, 0x02014b50, true)
    view.setUint16(4, 20, true)
    listed.set(shared, 6)
    view.setUint32(38, path.endsWith("/") ? 0x10 : 0, true)
    view.setUint32(42, at, true)
    listed.set(name, 46)
    list.push(listed)
    push(Uint8Array.of(0x50, 0x4b, 3, 4, ...shared, ...name))
    parts.forEach(push)
  }
  const [begins, count] = [at, entries.length]
  list.forEach(push)
  const end = new DataView(new ArrayBuffer(22))
  end.setUint32(0, 0x06054b50, true)
  end.setUint16(8, count, true)
  end.setUint16(10, count, true)
  end.setUint32(12, at - begins, true)
  end.setUint32(16, begins, true)
  push(new Uint8Array(end.buffer))
  return all
}
