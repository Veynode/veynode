import { afterAll, beforeAll, expect, test } from "bun:test"

import { GlobalRegistrator } from "@happy-dom/global-registrator"
import { folded } from "@veynode/protocol/search"

import { markWords, MOST, placesIn, placesOrLinks } from "./marks"

beforeAll(() => GlobalRegistrator.register())
afterAll(() => GlobalRegistrator.unregister())

const said = (text: string, ...words: string[]) => placesIn(text, words).map(([from, to]) => text.slice(from, to))

test("finds the words as they are written, whatever their capitals and accents", () => {
  expect(said("The Cache, a cafe\u0301 and the CAFÉ", "cache", "cafe")).toEqual(["Cache", "cafe\u0301", "CAFÉ"])
  expect(said("登录后再登录", "登录")).toEqual(["登录", "登录"])
  expect(said("İstanbul 👍 naïve", "istanbul", "naive")).toEqual(["İstanbul", "naïve"])
})

test("finds words whose letters go by those beside them, or are written in parts", () => {
  expect(said("Η ΟΔΟΣ μου, οδος", folded("ΟΔΟΣ"))).toEqual(["ΟΔΟΣ", "οδος"])
  for (const word of ["한글", "が", "각"]) {
    const text = `a ${word}. ${word.normalize("NFD")}!`
    expect(said(text, folded(word))).toEqual([word, word.normalize("NFD")])
  }
})

test("has one place where words lie over each other, and two where they only meet", () => {
  expect(said("searching", "arch", "search", "chi")).toEqual(["searchi"])
  expect(placesIn("foobar", ["bar", "foo"])).toEqual([
    [0, 3],
    [3, 6],
  ])
})

test("finds those that were too many before when others of them go", async () => {
  const words = "word ".repeat(10)
  document.body.innerHTML = `<article>${`<p>${words}</p>`.repeat(MOST / 10 + 50)}</article>`
  const row = document.querySelector("article")!
  const drawn = Promise.withResolvers<void>()
  const marks = markWords(document.body, "article", ["word"], () => false, drawn.resolve)
  const last = () => marks.rangesOf(row).at(-1)!.startContainer.parentElement
  expect(marks.rangesOf(row)).toHaveLength(MOST)
  expect(last()).toBe(row.children[99] as HTMLElement)
  row.children[3]!.firstChild!.nodeValue = "nothing"
  await drawn.promise
  expect(marks.rangesOf(row)).toHaveLength(MOST)
  expect(last()).toBe(row.children[100] as HTMLElement)
  marks.stop()
})

test("has the link for its place where only the address it leads to has the words", () => {
  document.body.innerHTML = `<article>On <a href="https://a.com/${encodeURI("灯塔")}/Where">the map</a> and <a href="b">it</a></article>`
  const found = (...words: string[]) =>
    placesOrLinks(document.querySelector("article")!, words).map((range) => range.toString())
  expect(found("灯塔")).toEqual(["the map"])
  expect(found("where", "map")).toEqual(["map"])
  expect(found("nowhere")).toEqual([])
})

test("a limit stops at the next separate hit, after all overlaps of the last match", () => {
  expect(placesIn("abcdefg abc", ["ef", "a", "bc", "cde", "g", ""], 2)).toEqual([
    [0, 1],
    [1, 6],
  ])
  expect(placesIn("word".repeat(MOST + 1), ["word"], MOST)).toHaveLength(MOST)
})

test("matches in one text node keep their own ranges when a different word is added", () => {
  document.body.innerHTML = "<article>word and word again</article>"
  const row = document.querySelector("article")!
  const last = placesOrLinks(row, ["word"])
  const next = placesOrLinks(row, ["and", "word"], last)
  expect(next.map((one) => one.toString())).toEqual(["word", "and", "word"])
  expect(next[0]).toBe(last[0])
  expect(next[2]).toBe(last[1])
})

test("a changed paragraph leaves the hits before and after it in order", async () => {
  document.body.innerHTML = "<article><p>word</p><p>word</p><p>word</p></article>"
  const row = document.querySelector("article")!
  const drawn = Promise.withResolvers<void>()
  const marks = markWords(document.body, "article", ["word"], () => false, drawn.resolve)
  const [first, , last] = marks.rangesOf(row)
  row.children[1]!.textContent = "word word"
  await drawn.promise
  const after = marks.rangesOf(row)
  expect(after).toHaveLength(4)
  expect(after[0]).toBe(first)
  expect(after[3]).toBe(last)
  marks.stop()
})
