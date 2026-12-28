import { afterEach, beforeEach, expect, jest, test } from "bun:test"

import { painterOn } from "./painter"

const real = globalThis.matchMedia
beforeEach(() => {
  jest.useFakeTimers()
  globalThis.matchMedia = (() => new EventTarget()) as unknown as typeof matchMedia
})
afterEach(() => {
  jest.useRealTimers()
  globalThis.matchMedia = real
})

function canvasOf() {
  const loseContext = jest.fn()
  const gl = new Proxy({}, { get: (_, name) => (name === "createShader" ? () => null : () => ({ loseContext })) })
  const canvas = Object.assign(new EventTarget(), { width: 9, height: 9, isConnected: true, getContext: () => gl })
  return { canvas, element: canvas as unknown as HTMLCanvasElement, loseContext }
}

test("gives back what a closed screen holds when its page has slid away", () => {
  const { canvas, element, loseContext } = canvasOf()
  painterOn(element).close()
  jest.advanceTimersByTime(320)
  canvas.isConnected = false
  jest.runAllTimers()
  expect(loseContext).toHaveBeenCalledTimes(1)
  expect(canvas).toMatchObject({ width: 0, height: 0 })
})

test("leaves a canvas alone that is still on the page, or that another painter draws on", () => {
  const { canvas, element, loseContext } = canvasOf()
  painterOn(element).close()
  jest.runAllTimers()
  painterOn(element).close()
  painterOn(element)
  canvas.isConnected = false
  jest.runAllTimers()
  expect(loseContext).not.toHaveBeenCalled()
  expect(canvas.width).toBe(9)
})
