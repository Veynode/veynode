import { expect, test } from "bun:test"

import type { Place } from "../../data/nodes"
import { inSafari, leadsToLocal, waysOutOf } from "./links"

const place = (name: string, more: object = {}, view: object = {}) =>
  ({
    ...{ name, reach: "there", isHere: false },
    ...more,
    view: { status: "online", webEngines: [], global: { session: { id: `${name}-global` } }, ...view },
  }) as unknown as Place

test("an address on the computer of an App is opened there, and never on the one of the chat", () => {
  const mac = place("mac", { isHere: true })
  const url = "http://localhost:5173/"
  const there = { name: "mini", global: "mini-global" }
  expect(waysOutOf(url, mac, true, place("mini"))).toEqual({ inside: false, outside: false, there })
  expect(waysOutOf(url, place("mini"), true, mac)).toMatchObject({ inside: false, outside: true })
  const nowhere = waysOutOf(url, mac, true, place("mini", {}, { webEngines: undefined }))
  expect(nowhere).toMatchObject({ inside: false, outside: false, why: expect.stringContaining("mini") })
  expect(waysOutOf(url, mac, true, undefined)).toMatchObject({ inside: false, outside: false })
  // The rest is the same wherever it is opened.
  expect(waysOutOf("https://example.com/", mac, true, undefined)).toMatchObject({ outside: true })
  expect(waysOutOf(url, mac, false, undefined)).toMatchObject({ inside: true })
})

test("a sign-in that comes back to the computer that asked is told from one that any device can do", () => {
  const google = "https://accounts.google.com/o/oauth2/auth?redirect_uri="
  expect(leadsToLocal(`${google}http%3A%2F%2Flocalhost%3A8085%2F`)).toBe(true)
  expect(
    leadsToLocal(`https://example.com/login?next=${encodeURIComponent(`${google}http%3A%2F%2F127.0.0.1%3A1%2F`)}`),
  ).toBe(true)
  expect(leadsToLocal(`${google}https%3A%2F%2Fexample.com%2Fcallback`)).toBe(false)
  expect(leadsToLocal("https://github.com/login/device")).toBe(false)
})

test("only an address with https is given to Safari by name", () => {
  expect(inSafari("https://example.com/a?b=c#d")).toBe("x-safari-https://example.com/a?b=c#d")
  expect(inSafari("http://example.com/")).toBeUndefined()
  expect(inSafari("mailto:a@example.com")).toBeUndefined()
})
