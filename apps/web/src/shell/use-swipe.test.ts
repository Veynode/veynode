import { afterAll, beforeAll, expect, test } from "bun:test"

import { GlobalRegistrator } from "@happy-dom/global-registrator"

// React looks for a DOM when it loads.
let React: typeof import("react")
let useSwipe: typeof import("./use-swipe").useSwipe
let createRoot: typeof import("react-dom/client").createRoot

beforeAll(async () => {
  GlobalRegistrator.register({ url: "https://app.test/", width: 402, height: 714 })
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  React = await import("react")
  ;({ createRoot } = await import("react-dom/client"))
  ;({ useSwipe } = await import("./use-swipe"))
})
afterAll(() => GlobalRegistrator.unregister())

/** A row that a finger is pulling aside. While it is `data-swiping` the list does not scroll. */
async function swiping() {
  function Row() {
    return React.createElement("div", { id: "row", ...useSwipe({ buttons: 2, goesFull: true, onFull() {} }).handle })
  }
  const box = document.body.appendChild(document.createElement("div"))
  const root = createRoot(box)
  await React.act(async () => root.render(React.createElement(Row)))
  const row = box.querySelector<HTMLElement>("#row")!
  row.setPointerCapture = () => {}
  const send = (type: string, x: number, pointerId = 1) =>
    React.act(async () => {
      const at = { clientX: x, clientY: 20, pointerId, pointerType: "touch", isPrimary: pointerId === 1 }
      row.dispatchEvent(new PointerEvent(type, { bubbles: true, ...at }))
    })
  await send("pointerdown", 300)
  await send("pointermove", 280)
  await send("pointermove", 260)
  expect(row.hasAttribute("data-swiping")).toBe(true)
  const leave = async () => {
    await React.act(async () => root.unmount())
    box.remove()
  }
  return { row, send, leave }
}

test("a second finger on a row that is swiped does not keep the list still for good", async () => {
  const { row, send, leave } = await swiping()
  await send("pointerdown", 200, 2)
  await send("pointerup", 260)
  await send("pointerup", 200, 2)
  expect(row.hasAttribute("data-swiping")).toBe(false)
  await leave()
})

test("the next touch frees the list when nobody told that the finger had gone", async () => {
  const { row, leave } = await swiping()
  await React.act(async () => {
    const touch = new Event("touchstart", { bubbles: true })
    document.body.dispatchEvent(Object.assign(touch, { touches: [{}] }))
  })
  expect(row.hasAttribute("data-swiping")).toBe(false)
  await leave()
})
