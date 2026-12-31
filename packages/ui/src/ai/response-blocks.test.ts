import { expect, test } from "bun:test"

import { diagramsIn, responseBlocks } from "./response-blocks"

const kinds = (markdown: string) => responseBlocks(markdown).map(({ type }) => type)

test("the blocks of an answer", () => {
  expect(kinds("# a\n\nb\n\n- c\n\n```\nd\n```\n\n| e |\n| --- |\n| f |")).toEqual([
    "heading",
    "paragraph",
    "list",
    "code",
    "table",
  ])
})

test("bold next to Chinese punctuation is bold", () => {
  expect(JSON.stringify(responseBlocks("**消息。**列表"))).toContain('"strong"')
})

test("code without the empty lines that are not drawn", () => {
  const [code] = responseBlocks("```\n\n\na\n\nb\n\n\n```")
  expect(code).toMatchObject({ type: "code", value: "\n\na\n\nb" })
})

test("formulas have to be drawn to know how high they are", () => {
  expect(kinds("a\n\n$x$")).toEqual(["math"])
  expect(kinds("from $5 to $10")).toEqual(["paragraph"])
})

test("a diagram has to be drawn to know how high it is", () => {
  expect(kinds("```mermaid\ngraph TD\n```\n\n> ```mermaid\n> graph TD\n> ```")).toEqual(["html", "blockquote"])
  expect(JSON.stringify(responseBlocks("> ```mermaid\n> graph TD\n> ```"))).toContain('"html"')
})

test("the diagrams that are written whole", () => {
  expect(diagramsIn("a\n\n```mermaid\ngraph TD\n```\n\n- b\n\n  ~~~mermaid\n  pie\n  ~~~\n\n$x$")).toEqual([
    "graph TD",
    "pie",
  ])
  expect(diagramsIn("```mermaid\ngraph TD\n  A --> B\n")).toEqual([])
  expect(diagramsIn("```ts\nmermaid\n```")).toEqual([])
})
