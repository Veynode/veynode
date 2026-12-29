import { expect, test } from "bun:test"

import { canUndo, redoLast, undoLast } from "./transfer"

/** Whatever has been asked for by now has been done. */
const settled = () => new Promise((resolve) => setImmediate(resolve))

test("what is taken back waits for what was done after it, and comes again in its order", async () => {
  const did: string[] = []
  const moved = Promise.withResolvers<void>()
  const step = (name: string, until?: Promise<void>) => {
    const again = async () => {
      did.push(`${name} again`)
      add()
    }
    const add = () =>
      canUndo(async () => {
        await until
        did.push(`${name} back`)
      }, again)
    add()
  }
  step("folder")
  step("move", moved.promise)
  undoLast()
  undoLast()
  await settled()
  expect(did).toEqual([])
  moved.resolve()
  await settled()
  expect(did).toEqual(["move back", "folder back"])
  redoLast()
  redoLast()
  await settled()
  expect(did.slice(2)).toEqual(["folder again", "move again"])
})

test("once something could not be taken back, nothing before it is", async () => {
  const did: string[] = []
  canUndo(
    async () => void did.push("folder back"),
    async () => {},
  )
  canUndo(
    () => Promise.reject(new Error("This is not there any more")),
    async () => {},
  )
  undoLast()
  undoLast()
  await settled()
  expect(did).toEqual([])
})
