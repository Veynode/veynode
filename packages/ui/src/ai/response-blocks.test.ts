import { expect, test } from "bun:test"

import { diagramsIn, listParts, plainItems, plainTable, responseBlocks, tableParts } from "./response-blocks"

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

test("an appended list item keeps earlier groups and the numbering and content of the whole list", () => {
  const items = (part: string) => {
    const [list] = responseBlocks(part)
    if (list?.type !== "list") throw Error("Expected a list")
    return list.children
  }
  for (const mark of ["-", "7)", "0."]) {
    const text = Array.from(
      { length: 43 },
      (_, i) => `${mark} Item **${i}** in \`a.ts\` and [b](https://example.com)`,
    ).join("\n")
    const { parts, start } = listParts(text)!
    expect(start).toBe(mark === "-" ? undefined : Number(mark[0]))
    expect(parts.length).toBeGreaterThan(1)
    expect(listParts(text + "\n" + mark)?.parts[0]).toBe(parts[0])
    const words = (value: unknown) => JSON.stringify(value, (key, item) => (key === "position" ? undefined : item))
    expect(words(parts.flatMap(items))).toEqual(words(items(text)))
  }
})

test("a number that is still being written stays in the preceding group", () => {
  const rows = Array.from({ length: 32 }, (_, i) => `${i + 1}. Item`).join("\n")
  const before = listParts(rows)!.parts
  const typing = listParts(rows + "\n33")!.parts
  expect(typing.length).toBe(before.length)
  expect(typing.at(-1)).toBe(before.at(-1) + "\n33")
  expect(listParts(rows + "\n33.")!.parts.slice(0, -1)).toEqual(before)
})

test("lists that may change across groups are parsed whole", () => {
  const rows = "- Example\n".repeat(40)
  for (const last of [
    "  - Nested",
    "- * Nested",
    "- - -",
    "- [x] Done",
    "- <i>Raw",
    "- [id]: /page",
    "* Other",
    "\n- Loose",
    "More",
  ])
    expect(listParts(rows + last)).toBeUndefined()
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

test("only literal list items can skip inline parsing", () => {
  expect(plainItems("3. Item 1\n4. Item 2")).toEqual(["Item 1", "Item 2"])
  for (const last of ["4", "4. www.example.org", "4. **bold**", "4. A &amp; B", "4. `code`", "4. "])
    expect(plainItems("3. Item 1\n" + last)).toBeUndefined()
})

test("literal table cells keep the parser's alignment and text", () => {
  const group = "| A | B | C | D |\n| --- | :--- | ---: | :---: |\n| Name | 123 | 40% | -3 |"
  const [parsed] = responseBlocks(group)
  if (parsed?.type !== "table" || !parsed.align) throw Error("Expected a table")
  expect(plainTable(group)).toEqual({
    align: parsed.align.map((side) => side ?? undefined),
    lines: parsed.children.map((row) =>
      row.children.map((cell) => {
        const [text] = cell.children
        if (text?.type !== "text") throw Error("Expected text")
        return text.value
      }),
    ),
  })
})

test("partial rows, rich text and escaped pipes still use Markdown", () => {
  for (const row of ["| a | b", "| a |", "| a | b | c |", "| a | **b** |", "| a | b\\|c |", "| a | [b](url) |"])
    expect(plainTable("| A | B |\n| --- | --- |\n" + row)).toBeUndefined()
})
