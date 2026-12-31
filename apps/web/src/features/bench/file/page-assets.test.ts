import type { FileContent } from "@veynode/protocol"
import { expect, test } from "bun:test"

import { beside, inlineCss } from "./page-assets"

const files: Record<string, FileContent> = {
  "/site/css/main.css": { kind: "text", version: "1", cut: false, text: '@import "more.css"; a{b:url(../dot.png)}' },
  "/site/css/more.css": { kind: "text", version: "1", cut: false, text: '@import "main.css";' },
  "/site/dot.png": { kind: "picture", version: "1", mimeType: "image/png", data: "AAAA" },
}
const read = async (path: string) => files[path] ?? { kind: "missing" as const, version: "" }

test("a relative address leads from the folder of its file, any other nowhere", () => {
  expect(beside("/site/css", "../a%20b.png?v=2#x")).toBe("/site/a b.png")
  expect(beside("C:/site", "./style.css")).toBe("C:/site/style.css")
  for (const address of ["https://a.b/c.css", "//a.b/c.css", "/c.css", "data:,x", "#top", ""])
    expect(beside("/site", address)).toBeUndefined()
})

test("a sheet gets what it names, from its own folder, also where sheets bring each other", async () => {
  const css = await inlineCss(read, "/site", "@import url(css/main.css) screen; i{b:url('gone.png')} u{b:url(../.env)}")
  expect(css).toContain('@import url("data:text/css;charset=utf-8,')
  expect(css).toContain(") screen; i{b:url('gone.png')} u{b:url(../.env)}")
  expect(decodeURIComponent(decodeURIComponent(css))).toContain('url("data:image/png;base64,AAAA")')
})
