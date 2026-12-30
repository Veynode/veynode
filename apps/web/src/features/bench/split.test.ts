import { expect, test } from "bun:test"

import {
  afterClosing,
  arrange,
  type Arrangement,
  countOf,
  type Layout,
  foldedIn,
  isSplit,
  moveBelow,
  moveOver,
  readArrangement,
  resize,
  sideAt,
  splitOff,
  stacked,
} from "./split"

/** As it looks: | side by side, / one above the other, * in front. */
const look = (layout: Layout): string =>
  isSplit(layout)
    ? `(${layout.parts.map(look).join(layout.across ? " | " : " / ")})`
    : layout.tabs.map((id) => (id === layout.front ? `${id}*` : id)).join(" ")

const whole = arrange(undefined, ["a", "b", "c", "d"], "b")
/** Pane 0 has a, b and c; pane 1 has d. */
const two = splitOff(whole, "d", 0, "right")
const all = ["a", "b", "c", "d"]

test("a pane is split at any side, also one that is a part of a split", () => {
  expect(look(whole.layout)).toBe("a b* c d")
  expect(look(two.layout)).toBe("(a b* c | d*)")
  expect(look(splitOff(two, "c", 0, "bottom").layout)).toBe("((a b* / c*) | d*)")
  expect(look(splitOff(two, "a", 1, "top").layout)).toBe("(b* c | (a* / d*))")
  // The one it came from had nothing else.
  expect(look(splitOff(two, "d", 0, "top").layout)).toBe("(d* / a b* c)")
})

test("the only tab of a pane leaves a blank one behind", () => {
  expect(look(splitOff(two, "d", 1, "bottom", "blank").layout)).toBe("(a b* c | (blank* / d*))")
  expect(look(splitOff(two, "d", 1, "bottom").layout)).toBe("(a b* c | d*)")
})

test("a tab nobody has placed comes to the pane that was used last", () => {
  expect(look(arrange(two, [...all, "new"], "new").layout)).toBe("(a b* c | d new*)")
  expect(look(arrange({ ...two, used: 0 }, ["new", ...all], undefined).layout)).toBe("(new a b* c | d*)")
})

test("the address says which pane is used, and the others keep their front", () => {
  const now = arrange(two, all, "a")
  expect([look(now.layout), now.used]).toEqual(["(a* b c | d*)", 0])
  // It names one that is gone.
  expect(arrange(two, all, "gone")).toEqual(two)
})

test("a pane without tabs goes, whoever closed or moved the last one", () => {
  const three = splitOff(two, "c", 1, "bottom")
  expect(look(arrange(three, ["a", "b", "c"], undefined).layout)).toBe("(a b* | c*)")
  expect(look(moveOver(two, "d", 0).layout)).toBe("a b c d*")
  expect(arrange(two, [], undefined).layout).toMatchObject({ tabs: [] })
})

test("what a tab leaves behind shows the one to its right", () => {
  expect(look(moveOver(two, "b", 1).layout)).toBe("(a c* | d b*)")
  expect(look(afterClosing(two, ["b"]).layout)).toBe("(a b c* | d*)")
})

test("the room it needs is what stands beside each other, or nothing of that where it is stacked", () => {
  const three = splitOff(two, "c", 1, "bottom").layout
  expect([countOf(three, true), countOf(three, false)]).toEqual([2, 2])
  expect([countOf(stacked(three), true), countOf(stacked(three), false)]).toEqual([1, 3])
})

test("a line moves only the split it is in", () => {
  const three = resize(splitOff(two, "c", 1, "bottom").layout, [1], 0.3)
  expect(three).toMatchObject({ share: 0.5, parts: [{ id: 0 }, { share: 0.3 }] })
})

test("a tab splits at the edge it is nearest to, and not in the middle", () => {
  const box = { left: 100, top: 0, width: 600, height: 300 }
  const sides = ["left", "right", "top", "bottom"] as const
  expect(sideAt({ x: 120, y: 150 }, box, sides)).toBe("left")
  expect(sideAt({ x: 400, y: 280 }, box, sides)).toBe("bottom")
  expect(sideAt({ x: 400, y: 150 }, box, sides)).toBeUndefined()
  expect(sideAt({ x: 90, y: 150 }, box, sides)).toBeUndefined()
  // No room for two side by side.
  expect(sideAt({ x: 120, y: 80 }, box, ["top", "bottom"])).toBe("top")
})

test("what is saved comes back, and anything else is nothing", () => {
  expect(readArrangement(JSON.parse(JSON.stringify(two)))).toEqual(two)
  expect(readArrangement(JSON.parse(JSON.stringify(under)))).toEqual(under)
  for (const other of [null, 3, [], { layout: { parts: [] }, used: 0 }, { tabs: [["a"], ["b"]], share: 0.5 }])
    expect(readArrangement(other)).toBeUndefined()
})

/** c and d are under the chat. */
const under = moveBelow(moveBelow(whole, "c"), "d")
const lookOf = ({ layout, below }: Arrangement) => [look(layout), below && look(below.pane)]

test("tabs go under the chat and come back, and the last one takes that pane away", () => {
  expect(lookOf(under)).toEqual(["a b*", "c d*"])
  const one = moveOver(under, "d", 0)
  expect(lookOf(one)).toEqual(["a b d*", "c*"])
  expect(lookOf(moveOver(one, "c", 0))).toEqual(["a b d c*", undefined])
  expect(lookOf(arrange(under, ["a", "b"], undefined))).toEqual(["a b*", undefined])
  expect(lookOf(splitOff(under, "d", 0, "right"))).toEqual(["(a b* | d*)", "c*"])
})

test("with all tabs under the chat nothing is beside it, until one comes there", () => {
  const all = moveBelow(moveBelow(under, "a"), "b")
  expect(lookOf(all)).toEqual(["", "c d a b*"])
  expect(arrange(all, ["a", "b", "c", "d"], undefined).used).toBe(all.used)
  expect(lookOf(moveOver(all, "a", 0))).toEqual(["a*", "c d b*"])
  expect(lookOf(arrange(all, ["a", "b", "c", "d", "new"], "new"))).toEqual(["new*", "a b* c d"])
  expect(lookOf(arrange(all, [], undefined))).toEqual(["", undefined])
  expect(look(foldedIn(all))).toBe("c d a b*")
  expect(look(foldedIn(under))).toBe("(a b* / c d*)")
})

test("under the chat comes a new tab only if it is a blank one, or takes the place of the one in front there", () => {
  expect(lookOf(arrange(under, [...all, "file"], "file"))).toEqual(["a b file*", "c d*"])
  const blank = arrange(under, [...all, "blank"], "blank", ["blank"])
  expect(lookOf(blank)).toEqual(["a b*", "c d blank*"])
  expect(lookOf(arrange(blank, [...all, "terminal"], undefined))).toEqual(["a b*", "c d terminal*"])
  // The person is at the bench beside the chat.
  expect(lookOf(arrange({ ...under, used: 0 }, [...all, "blank"], "blank", ["blank"]))).toEqual(["a b blank*", "c d*"])
})
