import { expect, test } from "bun:test"
import { defaultConfig } from "@veynode/protocol"

import { nothingYet, type NodeView } from "../data/node-view"
import { colorKeyOf, usualComputer } from "./ComputerIcon"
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

test("colorKeyOf prefers machineHash over account device id so colors survive re-adding", () => {
  expect(colorKeyOf(placeWith({ machineHash: "abc123", device: "pub-1", name: "host-a" }, { device: "pub-1" }))).toBe(
    "abc123",
  )
  expect(colorKeyOf(placeWith({ device: "pub-1", name: "host-a" }, { device: "pub-1" }))).toBe("pub-1")
  expect(colorKeyOf(placeWith({ name: "host-a" }, { name: "Custom Name" }))).toBe("host-a")
  expect(colorKeyOf(placeWith({}, { name: "Offline Box" }))).toBe("Offline Box")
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
