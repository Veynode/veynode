import { cjk } from "@streamdown/cjk"
import type { Nodes, Root, RootContent } from "mdast"
import remarkParse from "remark-parse"
import { defaultRemarkPlugins, parseMarkdownIntoBlocks } from "streamdown/core"
import { unified } from "unified"

import { boldLinks } from "./bold-links"
import { strikeDone } from "./done-tasks"
import { withFormulas } from "./formulas"
import { linkPaths } from "./paths"
import { isNumber } from "./whole-numbers"

/** What is done with the tree of the Markdown, and in an answer with `paths`. */
export const remarkPlugins = [...Object.values(defaultRemarkPlugins), strikeDone]
export const remarkPluginsWithPaths = [...remarkPlugins, linkPaths]

const parserOf = (plugins: typeof remarkPlugins) =>
  unified()
    .use(remarkParse)
    .use([...cjk.remarkPluginsBefore, ...plugins, ...cjk.remarkPluginsAfter])
    .freeze()
const markdown = parserOf(remarkPlugins)
const markdownWithPaths = parserOf(remarkPluginsWithPaths)

/** Only drawing them tells how high formulas are, and they may not be drawn yet. */
type Formula = { type: "math"; value: string }
type Block = RootContent | Formula

/**
 * What a MessageResponse draws for this Markdown: the same blocks, with the same words in them. A picture is a link or is
 * drawn (see `DrawLinked`), so how high that is only drawing it tells, too.
 */
export const responseBlocks = (text: string): Block[] => blocksOf(text, markdown)

/** The same for one with `paths`. */
export const responseBlocksWithPaths = (text: string): Block[] => blocksOf(text, markdownWithPaths)

/** Separate bodies of one pipe table. Every group is valid Markdown on its own, so only the last one grows. */
const TABLE_ROWS = 24
export function tableParts(block: string): string[] | undefined {
  if (!block.startsWith("|")) return
  const [head, rule, ...rows] = block.trimEnd().split("\n")
  // Leave other Markdown and tables with raw HTML to the regular parser. A tag can span multiple rows.
  if (!head || !rule || block.includes("<") || !/^\|(?:[ \t]*:?-+:?[ \t]*\|)+[ \t]*\r?$/.test(rule)) return
  if (!head.trimEnd().endsWith("|") || head.includes("\\") || head.split("|").length !== rule.split("|").length) return
  if (!rows.length || rows.some((line) => !line.startsWith("|"))) return
  const parts: string[] = []
  for (let at = 0; at < rows.length; at += TABLE_ROWS)
    parts.push(`${head}\n${rule}\n${rows.slice(at, at + TABLE_ROWS).join("\n")}`)
  return parts
}

/** Each point is one line of a tight list. Its neighbours cannot change how it is read. */
const LIST_ROWS = 16
const MARK = /^(?:(\d{1,9})([.)])|([-+*]))(?:[ \n]|$)/
const RULE = /^([*-])(?:[ \t]*\1){2,}[ \t]*$/
const NESTED = /^(?:\s|[>#]|```|~~~|\[[ \txX]\]|(?:[-+*]|\d{1,9}[.)])(?:\s|$))/
export function listParts(block: string): { start: number | undefined; parts: string[] } | undefined {
  const first = MARK.exec(block)
  if (!first || block.includes("<") || block.includes("]:") || block.includes("[^")) return
  const rows = block.split("\n")
  while (rows.at(-1) === "") rows.pop()
  // Until its dot or parenthesis arrives, a final number still belongs to the preceding point.
  if (first[1] && /^\d{1,9}$/.test(rows.at(-1)!)) {
    const number = rows.pop()
    rows[rows.length - 1] += "\n" + number
  }
  // Keep the same wrapper from the first item on, including when a selection spans two groups.
  const parts: string[] = []
  for (const [i, line] of rows.entries()) {
    const mark = MARK.exec(line)
    if (!mark || mark[2] !== first[2] || mark[3] !== first[3]) return
    // A rule, a nested block or a task needs the ordinary list, with its own markup.
    if (RULE.test(line) || NESTED.test(line.slice(mark[0].length))) return
    if (i % LIST_ROWS === 0) parts.push(rows.slice(i, i + LIST_ROWS).join("\n"))
  }
  return { start: first[1] === undefined ? undefined : Number(first[1]), parts }
}

const blocksOf = (text: string, parser: typeof markdown): Block[] =>
  withFormulas(text).some
    ? [{ type: "math", value: text }]
    : parseMarkdownIntoBlocks(boldLinks(text)).flatMap((block) =>
        (parser.runSync(parser.parse(block)) as Root).children.map(drawn),
      )

function drawn<T extends Nodes>(node: T): T {
  // A diagram is a picture, once it is drawn. Said to be HTML, which no list knows the height of.
  if (node.type === "code" && node.lang === "mermaid") return { type: "html", value: node.value } as unknown as T
  // Streamdown leaves out the empty lines at the end.
  if (node.type === "code") return { ...node, value: node.value.replace(/\n+$/, "") }
  if (!("children" in node)) return node
  const own = { ...node, children: node.children.map(drawn) }
  return node.type === "tableCell" ? { ...own, whole: isNumber(node) } : own
}

/** A fence that has its end. */
const CLOSED = /\n[ \t>]*(`{3,}|~{3,})[ \t]*$/

/** The words of the diagrams in this Markdown that are written whole. */
export function diagramsIn(text: string): string[] {
  if (!text.includes("mermaid")) return []
  return parseMarkdownIntoBlocks(text).flatMap((block) => {
    const written = block.trimEnd()
    const inside = (node: Nodes): string[] => {
      if (node.type === "code")
        return node.lang === "mermaid" && CLOSED.test(written.slice(0, node.position?.end.offset)) ? [node.value] : []
      return "children" in node ? node.children.flatMap(inside) : []
    }
    return inside(markdown.parse(block) as Root)
  })
}

/** What a picture without a description is called. */
export const pictureName = "Picture"

/** Only literal words and amounts. Leave markup, escapes, entities, automatic
 * links and any ambiguous spacing to the Markdown parser. */
const literal = /^[\p{L}\p{N}\p{M} ,，。！？、%°+()-]+$/u

/** A group already checked by listParts. A trailing number can still belong to the previous item. */
export function plainItems(group: string) {
  const items: string[] = []
  for (const line of group.split("\n")) {
    const at = line.indexOf(" ")
    if (at < 1) return
    const text = line.slice(at + 1)
    if (!literal.test(text) || text.trim() !== text) return
    items.push(text)
  }
  return items
}

/** A complete, rectangular group from tableParts with no inline Markdown. */
export function plainTable(group: string) {
  const [head, rule, ...rows] = group.split("\n")
  if (!head || !rule?.endsWith("|") || group.includes("\t")) return
  const cells = (line: string) =>
    line
      .slice(1, -1)
      .split("|")
      .map((cell) => cell.trim())
  const align = cells(rule).map((part) => {
    if (part.startsWith(":")) return part.endsWith(":") ? ("center" as const) : ("left" as const)
    return part.endsWith(":") ? ("right" as const) : undefined
  })
  const lines = []
  for (const line of [head, ...rows]) {
    if (!line.endsWith("|") || /[^\S ]/.test(line)) return
    const row = cells(line)
    if (row.length !== align.length || !row.every((cell) => literal.test(cell))) return
    lines.push(row)
  }
  return { align, lines }
}
