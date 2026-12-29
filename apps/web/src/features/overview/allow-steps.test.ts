import { expect, test } from "bun:test"
import type { ComputerPermission } from "@veynode/protocol"

import { allowStep } from "./allow-steps"

const lacks = (...missing: ComputerPermission[]) => ({ available: true, missing, program: "/Veynode.app" })

test("The card asks, goes along while the person allows, and looks at the screen once both are given", () => {
  expect(allowStep(lacks("accessibility", "screen_recording"), false, false)).toBe("ask")
  expect(allowStep(lacks("screen_recording"), false, false)).toBe("ask")
  expect(allowStep(lacks("screen_recording"), true, false)).toBe("settings")
  expect(allowStep(lacks(), true, false)).toBe("look")
  // Taken back meanwhile.
  expect(allowStep(lacks("accessibility"), true, false)).toBe("settings")
})

test("The card is not there when both were given elsewhere, when it was closed, or when there is nothing to allow", () => {
  expect(allowStep(lacks(), false, false)).toBeUndefined()
  expect(allowStep(lacks("accessibility"), false, true)).toBeUndefined()
  expect(allowStep(undefined, true, false)).toBeUndefined()
  expect(allowStep({ available: false, missing: [] }, true, false)).toBeUndefined()
  expect(allowStep({ available: true, missing: ["accessibility"] }, false, false)).toBeUndefined()
})
