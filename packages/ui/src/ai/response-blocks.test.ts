import { expect, test } from "bun:test"

import { diagramsIn, responseBlocks, tableParts } from "./response-blocks"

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

test("a growing pipe table keeps completed groups, cells and column alignment", () => {
  const rows = Array.from({ length: 65 }, (_, i) => `| **Row ${i}** | a\\|b | ${i} |`)
  const text = ["| Item | Note | Count |", "| :--- | :---: | ---: |", ...rows].join("\n")
  const parts = tableParts(text)!
  expect(parts.length).toBeGreaterThan(1)
  expect(tableParts(text + "\n| Next")?.[0]).toBe(parts[0])
  const table = (part: string) => {
    const [block] = responseBlocks(part)
    if (block?.type !== "table") throw Error("Expected a table")
    return block
  }
  const whole = table(text)
  const groups = parts.map(table)
  for (const group of groups) expect(group.align).toEqual(whole.align)
  const cells = (value: unknown) => JSON.stringify(value, (key, item) => (key === "position" ? undefined : item))
  expect(cells(groups.flatMap(({ children }, i) => children.slice(i === 0 ? 0 : 1)))).toEqual(cells(whole.children))
})

test("leave mixed Markdown, mismatched columns and raw HTML to the full parser", () => {
  expect(tableParts("| a |\n| --- |\n| b |\n\nMore")).toBeUndefined()
  expect(tableParts("| a | b |\n| --- |\n| c |")).toBeUndefined()
  expect(tableParts("| a |\n| --- |\n| <b> |\n| </b> |")).toBeUndefined()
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
