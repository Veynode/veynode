import { expect, test } from "bun:test"

import { hear, manager, toast } from "./toast"

test("what is said before there is a toaster is heard once there is one, in its order", () => {
  const heard: string[] = []
  const end = toast.busy("Saving")
  toast.error("Could not save. Try again")
  end()
  manager[" subscribe"](({ action, options }) => void heard.push(`${action} ${options.title ?? options.id}`))
  expect(heard).toEqual([])
  hear()
  expect(heard).toEqual(["add Saving", "add Could not save", "close toast 1"])
  toast.done("Saved")
  expect(heard.at(-1)).toBe("add Saved")
})
