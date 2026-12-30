import { expect, test } from "bun:test"
import { defaultConfig } from "@veynode/protocol"

import { nothingYet, type NodeView } from "../data/node-view"
import { colorKeysOf, usualComputer } from "./ComputerIcon"
import { nextIndependentIcon } from "./IconChoice"

const placeWith = (view: Partial<NodeView>, extra: { id?: string; device?: string; name?: string } = {}) => ({
  id: extra.id,
  device: extra.device,
  name: extra.name ?? "Studio Mac",
  view: { ...nothingYet, config: defaultConfig, ...view },
})

test("usualComputer prefers specific Mac models unless cloud, else form with system mark", () => {
  expect(usualComputer(placeWith({ system: "mac", form: "laptop", macModel: "macbook-pro" }))).toBe("macbook-pro")
  expect(usualComputer(placeWith({ system: "mac", form: "laptop", macModel: "macbook-air" }))).toBe("macbook-air")
  expect(usualComputer(placeWith({ system: "mac", form: "mini", macModel: "mac-mini" }))).toBe("mac-mini")
  expect(usualComputer(placeWith({ system: "mac", form: "mini", macModel: "mac-studio" }))).toBe("mac-studio")
  expect(usualComputer(placeWith({ system: "mac", form: "cloud", macModel: "mac-mini" }))).toBe("cloud-mac")
  expect(usualComputer(placeWith({ system: "mac", form: "desktop" }))).toBe("desktop-mac")
  expect(usualComputer(placeWith({ system: "windows", form: "laptop" }))).toBe("laptop-windows")
  expect(usualComputer(placeWith({ system: "linux", form: "cloud" }))).toBe("cloud-linux")
  expect(usualComputer(placeWith({ system: "linux", hasDesktop: false }))).toBe("server-linux")
  expect(usualComputer(placeWith({}))).toBe("desktop-any")
})

test("a color goes by the machine's fingerprint, unless two places have the same one", () => {
  const added = placeWith({ machineHash: "abc123" }, { device: "pub-1" })
  const clone = placeWith({ machineHash: "same" }, { device: "pub-2" })
  const other = placeWith({ machineHash: "same" }, { device: "pub-3" })
  const named = placeWith({ name: "host-a" }, { name: "Custom Name" })
  const offline = placeWith({}, { name: "Offline Box" })
  expect(colorKeysOf([added, clone, other, named, offline])).toEqual([
    "abc123",
    "pub-2",
    "pub-3",
    "host-a",
    "Offline Box",
  ])
})

test("nextIndependentIcon stores shape and color overrides independently and resets cleanly to null", () => {
  const defaults = { usual: "macbook-pro" as const, usualColor: "blue" as const }

  expect(nextIndependentIcon(undefined, { kind: "macbook-air" }, defaults)).toEqual({ kind: "macbook-air" })
  expect(nextIndependentIcon(undefined, { color: "pink" }, defaults)).toEqual({ kind: "", color: "pink" })
  expect(nextIndependentIcon({ kind: "macbook-air", color: "pink" }, { kind: "macbook-pro" }, defaults)).toEqual({
    kind: "",
    color: "pink",
  })
  expect(nextIndependentIcon({ kind: "macbook-air", color: "pink" }, { color: "blue" }, defaults)).toEqual({
    kind: "macbook-air",
  })
  expect(nextIndependentIcon({ kind: "", color: "pink" }, { color: "blue" }, defaults)).toBeNull()
  expect(nextIndependentIcon({ kind: "macbook-air" }, { kind: "macbook-pro" }, defaults)).toBeNull()

  expect(nextIndependentIcon(undefined, { color: "orange" }, { usual: "desktop-any", usualVaries: true })).toEqual({
    kind: "",
    color: "orange",
  })
  expect(nextIndependentIcon(undefined, { kind: "mac-studio" }, { usual: "desktop-any", usualVaries: true })).toEqual({
    kind: "mac-studio",
  })
})
