/** In the pixels of the page. */
export type Cover = { width: number; height: number }
/** `at`: which of them is shown, from 1. */
export type Found = { count: number; at: number }

/**
 * Runs in the page: marks where a text stands in it, and brings one of these places to where it is seen. `step`: 0 the
 * first one from here, 1 the next, -1 the one before. Without a text the marks go. `cover`: how much of the page's upper
 * right corner is under the bar, where nothing is seen.
 */
export function findIn(text: string, step: number, cover: Cover): Found {
  const world = globalThis as unknown as {
    veynodeFind?: { text: string; at: number; style: CSSStyleSheet; ranges: Range[] }
  }
  const NAMES = ["veynode-find", "veynode-find-now"] as const
  const last = world.veynodeFind
  for (const name of NAMES) CSS.highlights.delete(name)
  const leave = () => {
    if (last) document.adoptedStyleSheets = document.adoptedStyleSheets.filter((one) => one !== last.style)
    delete world.veynodeFind
    return { count: 0, at: 0 }
  }
  if (!text.trim() || !document.body) return leave()

  // Words may go on from one element to the next, but not from one paragraph to another.
  const blocks = new Map<Element, Element>()
  const blockOf = (element: Element): Element => {
    const known = blocks.get(element)
    if (known) return known
    const isInline = getComputedStyle(element).display.startsWith("inline") && element.parentElement
    const block = isInline ? blockOf(element.parentElement!) : element
    blocks.set(element, block)
    return block
  }
  const parts: { node: Text; from: number }[] = []
  let all = ""
  const words = text.trim().split(/\s+/)
  const wanted = new RegExp(
    words.map((word) => word.replaceAll(/[\\^$.*+?()[\]{}|/-]/g, "\\$&")).join("[ \\t\\n]+?"),
    "giu",
  )
  // Matches and their endpoints come in order, even across inline elements.
  let part = 0
  const placeOf = (index: number, isEnd: boolean) => {
    while (part + 1 < parts.length && (isEnd ? parts[part + 1]!.from < index : parts[part + 1]!.from <= index)) part++
    const { node, from } = parts[part]!
    return [node, Math.min(node.length, index - from)] as const
  }
  const ranges: Range[] = []
  const limit = 1000
  const across = text.includes("\n\n")
  let resume = 0
  const scan = () => {
    wanted.lastIndex = resume
    for (let match = wanted.exec(all); match; match = wanted.exec(all)) {
      resume = wanted.lastIndex
      if (!across && match[0].includes("\n\n")) continue
      const [start, from] = placeOf(match.index, false)
      const [end, to] = placeOf(resume, true)
      const old = last?.ranges?.[ranges.length]
      if (
        old &&
        old.startContainer === start &&
        old.startOffset === from &&
        old.endContainer === end &&
        old.endOffset === to
      ) {
        ranges.push(old)
      } else {
        const range = document.createRange()
        range.setStart(start, from)
        range.setEnd(end, to)
        ranges.push(range)
      }
      if (ranges.length === limit) break
    }
  }
  let batch = limit
  let before: Element | undefined
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
    const parent = node.parentElement
    if (!parent || !node.data || /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE)$/.test(parent.tagName)) continue
    if (!parent.checkVisibility({ visibilityProperty: true })) continue
    const block = blockOf(parent)
    if (before && block !== before) all += "\n\n"
    before = block
    parts.push({ node, from: all.length })
    all += node.data
    // Keep the unmatched suffix for phrases split between nodes. Double the batch
    // on sparse pages and never split a surrogate pair at a checkpoint.
    if (parts.length >= batch && !/[\uD800-\uDBFF]$/.test(node.data)) {
      scan()
      if (ranges.length === limit) break
      batch *= 2
    }
  }
  if (ranges.length < limit) scan()
  if (ranges.length === 0) return leave()
  const style = last?.style ?? new CSSStyleSheet()
  if (!last) {
    style.replaceSync(
      `::highlight(${NAMES[0]}) { background: #ffe58a; color: #000 } ::highlight(${NAMES[1]}) { background: #ff9632; color: #000 }`,
    )
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, style]
  }
  let at = 0
  let box: DOMRect | undefined
  if (last?.text === text) at = (last.at + step + ranges.length) % ranges.length
  else {
    for (const [i, range] of ranges.entries()) {
      const rect = range.getBoundingClientRect()
      if (i === 0) box = rect
      if (rect.bottom > 0) {
        at = i
        box = rect
        break
      }
    }
  }
  world.veynodeFind = { text, at, style, ranges }
  const now = ranges[at]!
  CSS.highlights.set(NAMES[0], new Highlight(...ranges.filter((range) => range !== now)))
  CSS.highlights.set(NAMES[1], new Highlight(now))
  const { top, bottom, left, right } = box ?? now.getBoundingClientRect()
  const isCovered = top < cover.height && right > innerWidth - cover.width
  if (isCovered || top < 0 || left < 0 || bottom > innerHeight || right > innerWidth)
    now.startContainer.parentElement?.scrollIntoView({ block: "center", inline: "nearest" })
  return { count: ranges.length, at: at + 1 }
}
