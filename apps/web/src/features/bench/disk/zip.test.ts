import { expect, test } from "bun:test"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { zipOf } from "./zip"

test("what is packed comes out as it was, with its folders and names in any language", async () => {
  const home = mkdtempSync(join(tmpdir(), "veynode-zip-"))
  try {
    const bytes = (text: string) => new TextEncoder().encode(text)
    const changed = Date.now()
    const packed = zipOf([
      { path: "Notes/", changed, parts: [] },
      { path: "Notes/中文.txt", changed, parts: [bytes("one, "), bytes("two")] },
      { path: "Notes/empty.txt", changed: 0, parts: [] },
    ])
    const program = `import sys, zipfile
z = zipfile.ZipFile(sys.argv[1])
print(z.testzip(), [(i.filename, i.is_dir(), z.read(i).decode()) for i in z.infolist()])`
    await Bun.write(join(home, "a.zip"), new Blob(packed))
    const said = await Bun.$`python3 -c ${program} ${join(home, "a.zip")}`
      .env({ ...process.env, PYTHONUTF8: "1" })
      .text()
    expect(said.trim()).toBe(
      "None [('Notes/', True, ''), ('Notes/中文.txt', False, 'one, two'), ('Notes/empty.txt', False, '')]",
    )
  } finally {
    rmSync(home, { recursive: true, force: true })
  }
})
