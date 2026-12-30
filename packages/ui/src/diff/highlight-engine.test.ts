import { expect, test } from "bun:test"

import { tokensOf } from "./coloured"
import { colour } from "./highlight-engine"
import { LANGUAGES } from "./languages"

async function linesOf(extension: string, text: string) {
  const colours = await colour(extension, text)
  return Array.from(colours!.starts, (_, i) => tokensOf({ ...colours!, text }, i)!)
}

test("every language there is can be coloured", async () => {
  const texts: Record<string, string> = {
    css: "a { color: red }",
    html: "<p>a</p>",
    markdown: "# a",
    json: '{ "a": 1 }',
    toml: 'a = "b"',
    yaml: "# \u00fc\na: 1",
  }
  const extensions = new Map(Object.entries(LANGUAGES).map(([extension, language]) => [language, extension]))
  for (const [language, extension] of extensions) {
    const lines = await linesOf(extension, texts[language] ?? '"a"')
    expect([extension, lines.flat().some(({ color }) => color?.startsWith("light-dark("))]).toEqual([extension, true])
  }
  // Its patterns have a class that only the newer flag of regular expressions knows.
  const [comment] = await linesOf("yaml", "# \u00fc\na: 1")
  expect(comment).toHaveLength(1)
})

test("the pieces of a long text spell its lines, and have the colours they have in a short one", async () => {
  const some = "/* a\r\n\r\n b */ const c = `d ${1}`\n\n"
  const text = some.repeat(2000)
  const lines = await linesOf("ts", text)
  expect(lines.map((line) => line.map(({ content }) => content).join(""))).toEqual(text.split(/\r?\n/))
  expect(lines.slice(-5, -1)).toEqual((await linesOf("ts", some)).slice(0, 4))
})

test("a block that is being written has the colours it has as a whole", async () => {
  const texts: Record<string, string> = {
    ts: "/* a\n\n b */ const c = `d ${1 +\n2} e\n`\n\nclass F<G> {\n  h = /i/\n}\n",
    py: 'def a():\n    """b\n\n    c"""\n    return "d"\n',
    html: "<style>\na { color: red }\n</style>\n<script>\nlet a = `\n`\n</script>\n",
    md: "# a\r\n\r\n```js\r\nlet b = 1\r\n```\r\n*c*\r\n",
    yaml: "a: |\n  b: c\n\n  d\ne: 1\n",
  }
  for (const [extension, text] of Object.entries(texts)) {
    const states = Array.from(text, (_, i) => text.slice(0, i + 1))
    const written: unknown[] = []
    for (const state of states) written.push(await colour(extension, state))
    for (const [i, state] of states.entries()) {
      // Of what was coloured before nothing is kept.
      await colour("json", "")
      expect([state, written[i]]).toEqual([state, await colour(extension, state)])
    }
  }
})

test("a text that is changed in the middle has the colours it has from scratch", async () => {
  const texts: Record<string, string> = {
    ts: "const a = `b ${1}`\r\n// c\r\n\r\nclass D<E> {\r\n  f = /g/\r\n}\r\n",
    css: "a {\n  color: red;\n}\n\n/* b */\n",
    py: 'def a():\n    """b"""\n\n    return "c"\n',
  }
  const edits = ["/*", "*/", "`", '"""', "x", "\n", "\r\n\r\n", "", "{ y }\n".repeat(700)]
  for (const [extension, some] of Object.entries(texts)) {
    const states = [some.repeat(300)]
    for (const [i, put] of edits.entries()) {
      const text = states.at(-1)!
      const at = Math.floor((text.length * (i + 1)) / (edits.length + 1))
      states.push(text.slice(0, at) + put + text.slice(at + (i % 3) * 50))
    }
    // And back again, which closes what was opened.
    states.push(...states.slice(0, -1).reverse())
    const written: unknown[] = []
    for (const state of states) written.push(await linesOf(extension, state))
    for (const [i, state] of states.entries()) {
      await colour("json", "")
      expect(Bun.deepEquals(written[i], await linesOf(extension, state))).toBe(true)
    }
  }
})

test("in a theme each piece has the one color of that, and the usual ones come back after it", async () => {
  const theme = (id: string, foreground: string) => ({
    id,
    source: { type: "dark", colors: {}, tokenColors: [{ scope: "string", settings: { foreground } }] },
  })
  const text = 'const a = "b"\n'
  const colorsIn = async (one?: ReturnType<typeof theme>) => {
    const colours = await colour("ts", text, one)
    return tokensOf({ ...colours!, text }, 0)!.map(({ color }) => color?.toLowerCase())
  }
  const usual = await colorsIn()
  expect(await colorsIn(theme("one", "#ff0000"))).toContain("#ff0000")
  expect(await colorsIn(theme("two", "#00ff00"))).toContain("#00ff00")
  expect(await colorsIn()).toEqual(usual)
})
