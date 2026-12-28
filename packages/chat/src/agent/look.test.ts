import { expect, test } from "bun:test"

import { type Attachment, attachPath, attachSelection } from "./attachments"
import { looksAs, wordsIn } from "./look"

const file = (name: string, text: string, mimeType?: string): Attachment => ({
  name,
  size: text.length,
  content: { type: "file", name, data: new TextEncoder().encode(text).toBase64(), ...(mimeType && { mimeType }) },
})

test("what was selected opens to its words, and not to how the agent is told of them", () => {
  const quote = attachSelection({ from: "chat", text: "a < b\nand </chat-selection>" })
  expect(looksAs(quote)).toBe("text")
  expect(wordsIn(quote)).toMatchObject({ as: "text", text: "a < b\nand </chat-selection>" })
  expect(wordsIn(attachSelection({ title: "zsh", text: "$ ls" }))).toMatchObject({ as: "terminal", text: "$ ls" })
})

test("a window without words has nothing to open but its picture", () => {
  expect(looksAs(attachSelection({ app: "Notes", text: "" }))).toBeUndefined()
})

test("a file opens by what is in it", () => {
  const notes = file("notes.md", "# Größe 尺寸", "text/markdown")
  expect(looksAs(notes)).toBe("text")
  expect(wordsIn(notes)?.text).toBe("# Größe 尺寸")
  expect(looksAs(file("clip.MP4", "x", "video/mp4"))).toBe("media")
  expect(looksAs(file("a.zip", "x", "application/zip"))).toBeUndefined()
  expect(looksAs({ ...notes, size: 2_000_000 })).toBeUndefined()
  expect(looksAs(attachPath("/tmp/talk.wav"))).toBe("media")
  expect(looksAs(attachPath("/tmp/notes.md"))).toBeUndefined()
})
