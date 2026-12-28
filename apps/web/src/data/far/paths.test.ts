import { expect, test } from "bun:test"

import { Paths } from "./paths"

const candidate = (address: string) => `candidate:1 1 UDP 2122317823 ${address} 50000 typ host`
const [cable, wifi] = [candidate("169.254.1.1"), candidate("192.168.1.5")]
const at = (cableMs: number, wifiMs?: number) => [
  { address: "169.254.1.1", ms: cableMs },
  ...(wifiMs === undefined ? [] : [{ address: "192.168.1.5", ms: wifiMs }]),
]
const lets = (paths: Paths) => [paths.lets(cable), paths.lets(wifi)]

test("the next line only goes to an address that is much faster", () => {
  const paths = new Paths()
  expect(paths.look([])).toBe(false)
  expect(paths.look(at(10, 50))).toBe(true)
  paths.ended(false)
  expect(lets(paths)).toEqual([true, false])
  expect(paths.only(`v=0\r\na=${cable}\r\na=${wifi}\r\na=mid:0\r\n`)).toBe(`v=0\r\na=${cable}\r\na=mid:0\r\n`)
  expect([1, 2, 3, 4].map(() => paths.look(at(10)))).toEqual([false, false, false, false])
  const even = new Paths()
  expect([1, 2, 3, 4].map(() => even.look(at(50, 60)))).toEqual([false, false, false, false])
})

test("all addresses are tried again when the chosen one stays slow or its line ends", () => {
  const paths = new Paths()
  paths.look(at(10, 50))
  paths.ended(false)
  let looks = 1
  while (!paths.look(at(300))) looks++
  expect(looks).toBeWithin(3, 6)
  paths.ended(false)
  expect(lets(paths)).toEqual([true, true])
  expect(paths.look(at(300, 50))).toBe(true)
  paths.ended(false)
  expect(lets(paths)).toEqual([false, true])
  paths.ended(false)
  expect(lets(paths)).toEqual([true, true])
})

test("after a line that lost much the next address has its turn", () => {
  const paths = new Paths()
  paths.look(at(10, 50))
  paths.ended(false)
  paths.ended(true)
  expect(lets(paths)).toEqual([false, true])
  paths.ended(true)
  expect(lets(paths)).toEqual([true, false])
})
