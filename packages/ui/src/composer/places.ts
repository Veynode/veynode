/** What decides where a word is in a field. */
const COPIED = ["font", "letterSpacing", "wordSpacing", "tabSize", "padding", "direction", "textAlign"] as const

export type Span = { from: number; to: number }

export type Mirror = { host: HTMLElement; last: Measurement | undefined; dispose: () => void }

/** Keep layout of the measuring copy local instead of adding a child to the body on every key. */
export function createMirror(field: HTMLTextAreaElement, draw: () => void): Mirror {
  const host = document.createElement("div")
  host.style.cssText = "position:fixed;top:0;left:0;contain:strict;visibility:hidden;pointer-events:none"
  document.body.append(host)
  const again = () => {
    mirror.last = undefined
    draw()
    // WebKit may still use the fallback font during the notification.
    mirror.last = undefined
  }
  const observer = new ResizeObserver(again)
  const mirror: Mirror = {
    host,
    last: undefined,
    dispose() {
      observer.disconnect()
      document.fonts.removeEventListener("loadingdone", again)
      host.remove()
    },
  }
  observer.observe(field)
  document.fonts.addEventListener("loadingdone", again)
  return mirror
}

type Measurement = {
  width: number
  styles: string[]
  text: string
  spans: Span[]
  places: DOMRect[][]
}

/** The prefix whose marks stay in place when the rest of the text wraps differently. */
export function stableEnd(
  before: string,
  after: string,
  look: Pick<CSSStyleDeclaration, "direction" | "textAlign">,
): number {
  if (before === after) return before.length
  let same = 0
  while (same < before.length && before.charCodeAt(same) === after.charCodeAt(same)) same++
  if (same === 0) return 0
  // WebKit can switch shaping for the whole field when a later paragraph gains RTL text.
  const complex = /[^ -~\n\u4e00-\u9fff，。、！？：；（）]/
  if (complex.test(before.slice(same)) || complex.test(after.slice(same))) return 0
  const line = before.lastIndexOf("\n", same - 1) + 1
  if (look.direction !== "ltr" || (look.textAlign !== "left" && look.textAlign !== "start")) return line
  if (complex.test(before.slice(line, same))) return line
  if (/[^ -~]/.test(before.slice(line)) || /[^ -~]/.test(after.slice(same))) {
    // Three consecutive Han characters leave two breaks clear of punctuation on either side.
    let run = 0
    for (let i = same - 1; i >= line; i--) {
      const code = before.charCodeAt(i)
      run = code >= 0x4e00 && code <= 0x9fff ? run + 1 : 0
      if (run === 3) return i
    }
    return line
  }
  // In Latin text keep a completed word between the marks and the edit.
  let space = before.lastIndexOf(" ", same - 1)
  while (space > line) {
    const previous = before.lastIndexOf(" ", space - 1)
    if (previous < line) break
    if (/^[A-Za-z0-9]+$/.test(before.slice(previous + 1, space))) return previous
    space = previous
  }
  return line
}

/** Where these parts of its words are in the field, from its corner: a box for each line that one is on. */
export function placesOf(spans: Span[], field: HTMLTextAreaElement, mirror?: Mirror): DOMRect[][] {
  if (spans.length === 0) return []
  const look = getComputedStyle(field)
  const styles = COPIED.map((name) => look[name])
  const width = field.clientWidth
  const value = field.value
  const last = mirror && document.fonts.status === "loaded" ? mirror.last : undefined
  const end =
    last && last.width === width && styles.every((style, i) => style === last.styles[i])
      ? stableEnd(last.text, value, look)
      : 0
  const reusable = ({ from, to }: Span, i: number) =>
    end > 0 && to <= end && last?.spans[i]?.from === from && last.spans[i]!.to === to
  if (last && last.spans.length === spans.length && spans.every(reusable)) return last.places
  // A field does not say where its words are, so they are set once more, out of sight.
  const copy = document.createElement("div")
  COPIED.forEach((name, i) => {
    copy.style[name] = styles[i]!
  })
  Object.assign(copy.style, {
    position: "fixed",
    top: "0",
    left: "0",
    visibility: "hidden",
    boxSizing: "border-box",
    width: `${width}px`,
    whiteSpace: "pre-wrap",
    overflowWrap: "break-word",
  })
  const text = document.createTextNode(value)
  copy.append(text)
  const parent = mirror?.host ?? document.body
  parent.append(copy)
  const corner = copy.getBoundingClientRect()
  const range = document.createRange()
  const places = spans.map((span, i) => {
    if (last && reusable(span, i)) return last.places[i]!
    const { from, to } = span
    range.setStart(text, Math.min(from, text.length))
    range.setEnd(text, Math.min(to, text.length))
    return Array.from(
      range.getClientRects(),
      ({ x, y, width, height }) => new DOMRect(x - corner.x, y - corner.y, width, height),
    )
  })
  copy.remove()
  if (mirror)
    mirror.last = document.fonts.status === "loaded" ? { width, styles, text: value, spans, places } : undefined
  return places
}
