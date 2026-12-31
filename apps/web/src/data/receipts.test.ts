import { expect, test } from "bun:test"
import { Receipts } from "./receipts"

test("a reloaded tab can retry an unconfirmed draft once, only on its original computer", async () => {
  const map = new Map<string, string>()
  const storage = {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value)
    },
    removeItem: (key: string) => {
      map.delete(key)
    },
  }
  const text = [{ type: "text" as const, text: "Private message" }]
  const page = new Receipts("one", storage)
  expect((await page.prepare("now", text, "a", "chat")).id).toBe("a")
  expect((await page.prepare("now", text, "b", "chat")).id).toBe("b")
  page.forget("b")
  expect(JSON.stringify([...map.values()])).not.toContain("Private message")
  expect((await new Receipts("two", storage).prepare("now", text, "c", "chat")).id).toBe("c")
  const back = new Receipts("one", storage)
  expect((await back.prepare("now", text, "d", "chat")).id).toBe("a")
  back.forget("a")
  expect((await new Receipts("one", storage).prepare("now", text, "e", "chat")).id).toBe("e")
})
