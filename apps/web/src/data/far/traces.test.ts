import { afterAll, expect, test } from "bun:test"

import { connectionLog } from "./connection-log"
import { leaveTrace, noteTraces } from "./traces"

const before = Object.getOwnPropertyDescriptor(globalThis, "localStorage")
const saved = new Map<string, string>()
Object.defineProperty(globalThis, "localStorage", {
  value: {
    getItem: (key: string) => saved.get(key) ?? null,
    setItem: (key: string, text: string) => void saved.set(key, text),
  },
  configurable: true,
})
afterAll(() => {
  if (before) Object.defineProperty(globalThis, "localStorage", before)
  else Reflect.deleteProperty(globalThis, "localStorage")
})

test("a start with nobody signed in says what was left where, also where nothing can be read", async () => {
  leaveTrace("in")
  await noteTraces()
  expect(connectionLog()).toMatch(/localStorage: in \S+, IndexedDB: unreadable, cache: unreadable/)
})
