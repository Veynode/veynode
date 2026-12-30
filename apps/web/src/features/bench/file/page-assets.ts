import type { FileContent } from "@veynode/protocol"

import { pathFrom } from "../paths"

/** Only these are read for a page, so that none can have any other file of the computer put into it. */
const ASSET = /\.(css|avif|gif|ico|jpe?g|png|svg|webp)$/i
/** A `url()` or an `@import` of a style sheet: what is before the address, the address, and what is after it. */
const IN_CSS = /(url\(\s*(["']?)|@import\s+(["']))([^"')]+)(\2\3)/gi
/** One sheet may bring another, which may bring the first. */
const DEEPEST = 3

type Read = (path: string) => Promise<FileContent>

/** Where a relative address of a file in `folder` leads. Undefined for one that is not relative. */
export function beside(folder: string, address: string): string | undefined {
  // A scheme, from the root of a site, or within the page itself.
  if (/^([a-z][a-z\d+.-]*:|[/\\#?]|$)/i.test(address)) return undefined
  return pathFrom(folder, unescaped(address.split(/[?#]/)[0]!))
}

function unescaped(part: string) {
  try {
    return decodeURIComponent(part)
  } catch {
    return part
  }
}

export const folderOf = (path: string) => path.slice(0, path.lastIndexOf("/") + 1).replace(/\/$/, "")

/** A `data:` address with what a relative one leads to. Undefined: it stays as it is. */
async function dataAddress(read: Read, folder: string, address: string, depth = 0): Promise<string | undefined> {
  const path = beside(folder, address.trim())
  if (path === undefined || !ASSET.test(path) || depth > DEEPEST) return undefined
  // Without one of them the page is shown all the same.
  const file = await read(path).catch(() => undefined)
  /** Such as which of the pictures in an SVG is meant. */
  const at = /#.*/.exec(address)?.[0] ?? ""
  if (file?.kind === "picture") return `data:${file.mimeType};base64,${file.data}${at}`
  if (file?.kind !== "text") return undefined
  if (/\.svg$/i.test(path)) return `data:image/svg+xml,${encodeURIComponent(file.text)}${at}`
  const css = await inlineCss(read, folderOf(path), file.text, depth + 1)
  return `data:text/css;charset=utf-8,${encodeURIComponent(css)}`
}

/** A style sheet of `folder`, with what it names beside it in it. */
export async function inlineCss(read: Read, folder: string, css: string, depth = 0): Promise<string> {
  const found = await Promise.all([...css.matchAll(IN_CSS)].map((match) => dataAddress(read, folder, match[4]!, depth)))
  let next = 0
  return css.replace(IN_CSS, (all, before: string, _, __, ___, after: string) => {
    const address = found[next++]
    // An address without quotes may have none of what a `data:` one of an SVG can have.
    if (address === undefined) return all
    return /["']$/.test(before) ? `${before}${address}${after}` : `${before}"${address}"${after}`
  })
}

/** An HTML file of `folder`, with its style sheets and pictures from beside it in it. */
export async function inlinePage(read: Read, folder: string, html: string): Promise<string> {
  const page = new DOMParser().parseFromString(html, "text/html")
  let changed = false
  const work: Promise<void>[] = []
  const put = (before: string, after: string | undefined, set: (value: string) => void) => {
    if (after === undefined || after === before) return
    changed = true
    set(after)
  }
  const attribute = (selector: string, name: string) => {
    for (const element of page.querySelectorAll(selector)) {
      const value = element.getAttribute(name)!
      work.push(dataAddress(read, folder, value).then((to) => put(value, to, (to) => element.setAttribute(name, to))))
    }
  }
  attribute('link[rel~="stylesheet" i][href], link[rel~="icon" i][href]', "href")
  attribute('img[src], input[type="image" i][src]', "src")
  attribute("video[poster]", "poster")
  attribute("image[href]", "href")
  // A `data:` address has a comma, so each is taken apart first and put together after.
  for (const element of page.querySelectorAll("img[srcset], source[srcset]")) {
    const value = element.getAttribute("srcset")!
    const each = value.split(",").map(async (one) => {
      const [address = "", ...size] = one.trim().split(/\s+/)
      return [(await dataAddress(read, folder, address)) ?? address, ...size].join(" ")
    })
    work.push(Promise.all(each).then((all) => put(value, all.join(", "), (to) => element.setAttribute("srcset", to))))
  }
  for (const element of page.querySelectorAll("style")) {
    const css = element.textContent ?? ""
    work.push(inlineCss(read, folder, css).then((to) => put(css, to, (to) => (element.textContent = to))))
  }
  for (const element of page.querySelectorAll("[style]")) {
    const css = element.getAttribute("style")!
    work.push(inlineCss(read, folder, css).then((to) => put(css, to, (to) => element.setAttribute("style", to))))
  }
  await Promise.all(work)
  // As it was written, where nothing is to be put in.
  if (!changed) return html
  return `${page.doctype ? "<!doctype html>" : ""}${page.documentElement.outerHTML}`
}
