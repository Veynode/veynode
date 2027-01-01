import type { GrammarState, LanguageRegistration } from "shiki/core"

import { type Colours, Colouring } from "./coloured"
import type { ThemeSource } from "./code-theme"
import type { Highlighter } from "./highlight-core"
import { LANGUAGES } from "./languages"

/**
 * Colours code with shiki. The core, the JavaScript regex engine (no WebAssembly), both themes and each language load
 * the first time one is needed, and are shared by everything after that.
 */

/** An MCP App has a promise in their place, see its vite.config.ts: its page is one file, and too large with all of them. */
const LOADERS: Record<string, () => Promise<{ default: LanguageRegistration[] | Promise<LanguageRegistration[]> }>> = {
  typescript: () => import("shiki/langs/typescript.mjs"),
  javascript: () => import("shiki/langs/javascript.mjs"),
  json: () => import("shiki/langs/json.mjs"),
  python: () => import("shiki/langs/python.mjs"),
  go: () => import("shiki/langs/go.mjs"),
  rust: () => import("shiki/langs/rust.mjs"),
  swift: () => import("shiki/langs/swift.mjs"),
  kotlin: () => import("shiki/langs/kotlin.mjs"),
  java: () => import("shiki/langs/java.mjs"),
  c: () => import("shiki/langs/c.mjs"),
  cpp: () => import("shiki/langs/cpp.mjs"),
  css: () => import("shiki/langs/css.mjs"),
  html: () => import("shiki/langs/html.mjs"),
  markdown: () => import("shiki/langs/markdown.mjs"),
  shellscript: () => import("shiki/langs/shellscript.mjs"),
  yaml: () => import("shiki/langs/yaml.mjs"),
  toml: () => import("shiki/langs/toml.mjs"),
  sql: () => import("shiki/langs/sql.mjs"),
}

/** Shiki has the same grammar three times, under different names. */
const SAME: Record<string, string> = { tsx: "javascript", jsx: "javascript" }

let highlighter: Promise<Highlighter> | undefined
const loaded = new Map<string, Promise<void>>()

/**
 * So many characters are coloured at a time, up to the end of a line: what makes tokens takes 100 times as much memory
 * meanwhile, and a page that has no worker goes on in between.
 */
const PART = 20_000
const others = () => new Promise((done) => setTimeout(done))
/** After so many characters it is kept how the grammar stands: from there the next text can go on. */
const STEP = 2000

/** The colours of `text` as a file with this extension; undefined for one that is not in the table. */
export async function colour(extension: string, text: string, theme?: ThemeSource): Promise<Colours | undefined> {
  const language = LANGUAGES[extension]
  const name = language && (SAME[language] ?? language)
  const load = name && LOADERS[name]
  if (!load) return undefined
  const shiki = await (highlighter ??= import("./highlight-core").then((core) => core.start()))
  if (!loaded.has(name)) {
    const loading = load().then(async (m) => shiki.load(...(await m.default)))
    loaded.set(name, loading)
    // Without a connection it could not come. The next text asks again.
    loading.catch(() => loaded.delete(name))
  }
  await loaded.get(name)
  if (theme) await shiki.loadTheme(theme.id, theme.source)
  const last = text.lastIndexOf("\n") + 1
  const isAlike = before?.name === name && before.theme === theme?.id
  const goesOn = isAlike && text.startsWith(before!.text)
  const known = goesOn || !isAlike ? undefined : before
  const whole = goesOn ? before! : begun(name, theme?.id, known, text)
  /** From `end` on it is the same as the one before, where it was so many characters nearer to the beginning. */
  const longer = known ? text.length - known.all.length : 0
  const end = known ? text.length - alikeAtEnd(known.all, text, whole.text.length) : 0
  const paint = (part: string) => {
    const from = whole.text.length
    const { lines, state } = shiki.tokens(part, name, whole.marks.at(-1)?.state, theme?.id)
    for (const line of lines) {
      const [first] = line
      const pieces = line.map(({ content, offset, variants }) => ({
        end: from + offset + content.length,
        look: {
          color: colorOf(variants, theme !== undefined),
          fontStyle: variants.light?.fontStyle,
        },
      }))
      whole.colouring.add(first?.content ? pieces : [], first?.content ? from + first.offset : 0)
    }
    return state
  }
  let nextMark = 0
  let rested = whole.text.length
  while (whole.text.length < last) {
    const at = whole.text.length
    // Where the text before had a mark, if the rest is the same: it may stand there as it did then.
    const through = Math.max(at, end) - longer
    while (known && nextMark < known.marks.length && known.marks[nextMark]!.at <= through) nextMark++
    const mark = known?.marks[nextMark]
    const to = Math.min(text.indexOf("\n", Math.min(at + STEP, last - 1)) + 1, mark ? mark.at + longer : last)
    // Without its last break: that would be another line, an empty one.
    const state = paint(text.slice(at, to).replace(/\r?\n$/, ""))
    whole.text = text.slice(0, to)
    whole.marks.push({ at: to, lines: whole.colouring.lines, state })
    if (known && mark && mark.at + longer === to && shiki.isSame(mark.state, state)) {
      const by = whole.colouring.lines - mark.lines
      whole.colouring.take(known.colouring, mark.lines, known.marks.at(-1)!.lines, longer)
      for (let i = nextMark + 1; i < known.marks.length; i++) {
        const one = known.marks[i]!
        whole.marks.push({ ...one, at: one.at + longer, lines: one.lines + by })
      }
      whole.text = text.slice(0, last)
    }
    if (whole.text.length < last && to - rested >= PART && typeof document !== "undefined") {
      rested = to
      await others()
    }
  }
  const { colouring } = whole
  const { lines } = colouring
  paint(text.slice(last))
  const { colours } = colouring
  colouring.cut(lines)
  whole.all = text
  before = whole
  return colours
}

type Variants = Partial<Record<string, { color?: string | undefined }>>
/** One theme has its own color, whatever the page is. */
const colorOf = ({ light, dark }: Variants, isOne: boolean): string | undefined =>
  isOne ? light?.color : light?.color && dark?.color && `light-dark(${light.color}, ${dark.color})`

/** How the grammar stood after so many characters and lines. */
type Mark = { at: number; lines: number; state: GrammarState }
/**
 * The whole lines of the text that was coloured last. Mostly the next one is the same but for a few lines, as somebody
 * writes in it: only from the mark before these to where the grammar stands as before is it coloured again.
 * `all`: the text with its last line.
 */
type Whole = { name: string; theme: string | undefined; all: string; text: string; colouring: Colouring; marks: Mark[] }
let before: Whole | undefined

/** With what is the same at the beginning of the one before. */
function begun(name: string, theme: string | undefined, known: Whole | undefined, text: string): Whole {
  const colouring = new Colouring()
  if (!known) return { name, theme, all: "", text: "", colouring, marks: [] }
  // Only whole stretches ending at a grammar checkpoint can be reused.
  const marks: Mark[] = []
  let same = 0
  for (const mark of known.marks) {
    if (!text.startsWith(known.text.slice(same, mark.at), same)) break
    marks.push(mark)
    same = mark.at
  }
  const { at, lines } = marks.at(-1) ?? { at: 0, lines: 0 }
  colouring.take(known.colouring, 0, lines, 0)
  return { name, theme, all: "", text: text.slice(0, at), colouring, marks }
}

/** So many characters at their ends are the same, without the first `from` of both. */
function alikeAtEnd(one: string, other: string, from: number): number {
  const most = Math.min(one.length, other.length) - from
  let same = 0
  while (
    same + STEP <= most &&
    one.endsWith(other.slice(other.length - same - STEP, other.length - same), one.length - same)
  )
    same += STEP
  while (same < most && one[one.length - 1 - same] === other[other.length - 1 - same]) same++
  return same
}
