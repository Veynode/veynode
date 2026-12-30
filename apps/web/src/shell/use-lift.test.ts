import { afterAll, afterEach, beforeAll, expect, test } from "bun:test"

import { GlobalRegistrator } from "@happy-dom/global-registrator"

// React and Motion look for a DOM when they load.
let React: typeof import("react")
let ui: typeof import("@veynode/ui")
let useLift: typeof import("./use-lift").useLift
let createRoot: typeof import("react-dom/client").createRoot

beforeAll(async () => {
  GlobalRegistrator.register({ url: "https://app.test/", width: 402, height: 714 })
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  React = await import("react")
  ;({ createRoot } = await import("react-dom/client"))
  ui = await import("@veynode/ui")
  ;({ useLift } = await import("./use-lift"))
})
afterAll(() => GlobalRegistrator.unregister())

let leave = async () => {}
afterEach(() => leave())

const until = async (is: () => boolean) => {
  while (!is()) await React.act(() => new Promise<void>((done) => setTimeout(done, 5)))
}
/** What was asked of Motion's frames before is done. */
const nextFrames = () =>
  React.act(() => new Promise<void>((done) => ui.frame.postRender(() => ui.frame.postRender(() => done()))))

/** A list with one row that a finger has lifted. `said` is what the list was told, each thing once. */
async function lifted() {
  const said: string[] = []
  const say = (what: string) => said.at(-1) !== what && said.push(what)
  const { createElement: h, useRef } = React
  const { Reorder } = ui
  function Row({ list }: { list: React.RefObject<HTMLElement | null> }) {
    const { item, handle } = useLift({
      axis: "y",
      within: list,
      onLift: () => say("lift"),
      onDrop: (keep) => say(keep ? "kept" : "dropped"),
    })
    return h(Reorder.Item, { as: "div", value: "a", id: "row", onDrag: () => say("over"), ...item, ...handle } as never)
  }
  function List({ has }: { has: boolean }) {
    const list = useRef<HTMLElement>(null)
    const row = has && h(Row, { list })
    return h(Reorder.Group, { as: "div", ref: list, axis: "y", values: ["a"], onReorder() {} } as never, row)
  }
  const box = document.body.appendChild(document.createElement("div"))
  const root = createRoot(box)
  leave = async () => {
    window.dispatchEvent(new PointerEvent("pointercancel", { pointerId: 7, isPrimary: true }))
    await nextFrames()
    await React.act(async () => root.unmount())
    box.remove()
  }
  const draw = (has: boolean) => React.act(async () => root.render(h(List, { has })))
  await draw(true)
  const row = document.getElementById("row")!
  row.setPointerCapture = () => {}
  const send = (type: string, y: number) => {
    const at = { clientX: 50, clientY: y, pointerId: 7, pointerType: "touch", isPrimary: true }
    const event = new PointerEvent(type, { bubbles: true, ...at })
    // happy-dom leaves these out, and Motion goes by them.
    row.dispatchEvent(Object.defineProperties(event, { pageX: { value: 50 }, pageY: { value: y } }))
  }
  await React.act(async () => send("pointerdown", 100))
  await until(() => row.hasAttribute("data-lifted"))
  await React.act(async () => send("pointermove", 112))
  return { said, send, draw, row }
}

for (const [end, last] of [
  ["pointercancel", "dropped"],
  ["pointerup", "kept"],
] as const) {
  test(`the list hears of the end of a drag that had just begun: ${end}`, async () => {
    const { said, send, row } = await lifted()
    // Before Motion has a frame for the move.
    await React.act(async () => {
      send("pointermove", 125)
      send(end, 125)
    })
    await nextFrames()
    expect(said.at(-1)).toBe(last)
    expect(row.hasAttribute("data-lifted")).toBe(false)
  })

  test(`nothing is dragged on after the end of a drag: ${end}`, async () => {
    const { said, send } = await lifted()
    await React.act(async () => send("pointermove", 125))
    await until(() => said.includes("over"))
    await React.act(async () => {
      send("pointermove", 140)
      send(end, 140)
    })
    await nextFrames()
    expect(said.at(-1)).toBe(last)
  })
}

test("a row that goes away while it is dragged is dropped", async () => {
  const { said, send, draw } = await lifted()
  await React.act(async () => send("pointermove", 125))
  await until(() => said.includes("over"))
  await draw(false)
  await nextFrames()
  expect(said.at(-1)).toBe("dropped")
})

test("the next touch frees the list when nobody told that the finger had gone", async () => {
  const { said, send, row } = await lifted()
  await React.act(async () => send("pointermove", 125))
  await until(() => said.includes("over"))
  await React.act(async () => {
    const touch = new Event("touchstart", { bubbles: true })
    document.body.dispatchEvent(Object.assign(touch, { touches: [{}] }))
  })
  await nextFrames()
  expect(said.at(-1)).toBe("dropped")
  expect(row.hasAttribute("data-lifted")).toBe(false)
})
