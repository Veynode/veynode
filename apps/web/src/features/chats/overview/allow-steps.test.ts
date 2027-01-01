import { expect, test } from "bun:test"
import type { ComputerPermission } from "@veynode/protocol"

import { allowCard, type AllowState, screenStep } from "./allow-steps"

const lacks = (...missing: ComputerPermission[]) => ({ available: true, missing, program: "/Veynode.app" })
const card = (state: Partial<AllowState>) =>
  allowCard({
    status: lacks(),
    files: "missing",
    notices: "off",
    isSeen: false,
    acting: undefined,
    isClosed: false,
    isMoreClosed: false,
    ...state,
  })

test("The card asks for the screen, stays for what is optional, and goes once all is given", () => {
  expect(card({ status: lacks("screen_recording") })).toBe("all")
  expect(card({ acting: "screen" })).toBe("all")
  expect(card({ acting: "screen", isSeen: true })).toBe("all")
  expect(card({ acting: "screen", isSeen: true, files: "restart", notices: "on" })).toBe("all")
  expect(card({ acting: "screen", files: "allowed", notices: "on" })).toBe("all")
  expect(card({ acting: "screen", isSeen: true, files: "allowed", notices: "on" })).toBe("ready")
})

test("Where the screen can be seen already, it asks for what is optional until it is closed", () => {
  expect(card({})).toBe("more")
  expect(card({ isMoreClosed: true })).toBeUndefined()
  expect(card({ acting: "more", files: "allowed" })).toBe("more")
  expect(card({ acting: "more", files: "allowed", notices: "on" })).toBe("ready")
  expect(card({ files: "allowed", notices: "on" })).toBeUndefined()
  // The screen was closed before, and was allowed elsewhere.
  expect(card({ isClosed: true })).toBe("more")
})

test("There is no card for what was refused, cannot be given, or is not known yet", () => {
  expect(card({ status: lacks("accessibility"), isClosed: true })).toBeUndefined()
  expect(card({ files: null, notices: "blocked" })).toBeUndefined()
  expect(card({ files: null, notices: null })).toBeUndefined()
  expect(card({ files: undefined })).toBeUndefined()
  expect(card({ status: undefined, acting: "screen" })).toBeUndefined()
  expect(card({ status: { available: false, missing: [] } })).toBeUndefined()
  expect(card({ status: { available: true, missing: ["accessibility"] } })).toBeUndefined()
})

test("The screen is asked for, allowed in the settings, and then looked at", () => {
  expect(screenStep(["accessibility"], undefined)).toBe("ask")
  expect(screenStep(["accessibility"], "more")).toBe("ask")
  expect(screenStep(["accessibility"], "screen")).toBe("settings")
  expect(screenStep([], "screen")).toBe("look")
})
