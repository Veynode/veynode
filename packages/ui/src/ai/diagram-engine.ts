import mermaid from "mermaid"

/**
 * A Mermaid diagram as a picture. In an `<img>` nothing in it runs or can be pressed, and the page's policy keeps what
 * it names elsewhere from loading: the text is a model's.
 */
export type Drawn = { src: string; width: number; height: number }

/** A picture has none of the page's fonts, so it is measured and drawn in the system's. */
const FONT = "ui-sans-serif, system-ui, sans-serif"

let count = 0
/** What Mermaid is set to holds for all of it: one at a time. */
let queue: Promise<unknown> = Promise.resolve()

async function render(code: string, isDark: boolean): Promise<Drawn> {
  mermaid.initialize({
    startOnLoad: false,
    securityLevel: "strict",
    suppressErrorRendering: true,
    theme: isDark ? "dark" : "neutral",
    fontFamily: FONT,
    // Labels of HTML are not drawn alike everywhere in a picture.
    htmlLabels: false,
  })
  const { svg } = await mermaid.render(`diagram-${++count}`, code)
  const root = new DOMParser().parseFromString(svg, "text/html").querySelector("svg")!
  const [, , width = 0, height = 0] = (root.getAttribute("viewBox") ?? "").split(/[\s,]+/).map(Number)
  // As wide as all it is in, it says. A picture has to say how large it is.
  root.setAttribute("width", String(width))
  root.setAttribute("height", String(height))
  const src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(root))}`
  return { src, width, height }
}

/** Rejects what is not a diagram. */
export function draw(code: string, isDark: boolean): Promise<Drawn> {
  const next = queue.then(() => render(code, isDark))
  queue = next.catch(() => {})
  return next
}
