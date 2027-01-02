import { duration, ease, wayMs } from "@veynode/ui"

import { cardName, type Leaving, type LeavingNote } from "../room/leaving"
import { WAITING } from "./FromWaiting"
import { along } from "./pace"
import { animate, curve, still } from "./use-glide"

/** A message that took longer to come has nothing to do with it any more. */
const SOON_MS = 5000
/** A card is as high in the talk as in the composer, but for its border. */
const SAME = 8

const GLIDE = curve(ease.out)
/** So many straight pieces look round. */
const PIECES = 24
/** How round the arc is: 0 is a straight line, and with 1 it goes straight to the side first and comes in from below. */
const ROUND = 0.75
/** After this part of its way a line has become its card. */
const SEEN = 0.5
/** And after this one its words are gone, and those of the card come. */
const READ = 0.12
/** Its ground stays under the card until then, or both would be pale. */
const HELD = 0.35

/**
 * A sent message comes out of the composer: the words rise from where they stood, and each picture and card from its own
 * place there. A picture and a video grow from the small one. All of it goes in an arc: over to its side first, and then up. The further that is, the longer it takes.
 */
export function lift(row: Element, words: Element, left: Leaving | undefined, inFrames: number, glide?: Glide) {
  const content = row.querySelector('[data-slot="message-content"]')
  if (!content || still()) return
  const bubble = content.querySelector('[data-slot="bubble"]')
  const pictures = [...content.querySelectorAll('[data-slot="sent-pictures"] > [data-slot="picture-tile"]')]
  const all = [...content.children].filter(
    (part) => !part.matches('[data-slot="sent-pictures"]') && !isIn(bubble, part),
  )
  const cards = all.filter((card) => !card.querySelector("[data-app]"))
  const { parts = [], notes = [] } = left && performance.now() - left.at < SOON_MS ? left : {}
  const fromPictures = parts.filter(({ picture }) => picture)
  const fromCards = parts.filter(({ picture }) => !picture)
  const flights: (() => void)[] = []
  // Up, and one way for all of it, or its parts would come apart. From below, where a high one is as near as any. It is
  // less than none while the talk glides up a long way: what is sent goes against that, and has to keep its time.
  const way = words.getBoundingClientRect().bottom - content.getBoundingClientRect().bottom
  const said = bubble ?? content
  const from = words.getBoundingClientRect()
  const aside = from.left + 4 - said.getBoundingClientRect().left
  const far = way < 0 ? 0 : Math.hypot(aside, way)
  const ms = glide?.ms ?? wayMs(far, duration.glide)
  const px = glide?.px ?? 0
  /** What nobody knows the place of goes with the words. */
  const rest: Element[] = bubble ? [[...content.children].find((part) => isIn(bubble, part)) ?? bubble] : []
  if (pictures.length === fromPictures.length)
    for (const [i, tile] of pictures.entries()) flights.push(growing(tile, fromPictures[i]!, { ms, inFrames, px }))
  else rest.push(...pictures)
  if (cards.length === fromCards.length) {
    // They stand in another order in the talk: texts before files.
    const open = [...fromCards]
    for (const card of cards) {
      const name = cardName(card)
      const [from] = open.splice(
        Math.max(
          0,
          open.findIndex((one) => one.name === name),
        ),
        1,
      )
      const film = card.querySelector('[data-slot="video-tile"]')
      // Its picture was in the composer already.
      if (film && from!.film) flights.push(growing(film, { box: from!.film }, { ms, inFrames, px }))
      else flights.push(moving(card, from!.box, { ms, inFrames, px }))
    }
  } else rest.push(...cards)
  const lines = [...notes]
  for (const card of all.filter((one) => !cards.includes(one))) {
    const i = lines.findIndex(({ name }) => name === cardName(card))
    const [note] = i < 0 ? [] : lines.splice(i, 1)
    if (note) flights.push(unfolding(card, note, { ms, inFrames, px }))
    else rest.push(card)
  }
  const first = bubble ?? rest.at(-1)
  if (first) {
    const to = first.getBoundingClientRect()
    const way = arc([from.left + 4 - to.left, from.top + from.height / 2 - (to.top + to.height / 2)], [0, 0], 0, px)
    for (const part of rest)
      flights.push(() => animate(part, way, { ms: glide?.ms ?? wayMs(far, duration.pop), inFrames }))
  }
  // Everything is measured before anything moves.
  for (const fly of flights) fly()
  return ms
}

/**
 * What comes under a message that is still on its way is there at once, with its room, but is seen only when that is in
 * its place, `ms` from now. Returns what ends it: for the next message, which is under this one too.
 */
export function holdBack(row: Element, talk: Element, ms: number): () => void {
  const lands = performance.now() + ms
  const hide = (el: Element) => {
    const isUnder = row.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING
    const delay = lands - performance.now()
    if (!row.isConnected || !isUnder || delay <= 0 || el.closest(WAITING)) return
    el.animate([{ opacity: 0, easing: GLIDE }, { opacity: 1 }], {
      duration: duration.tint * 1000,
      delay,
      fill: "backwards",
    })
  }
  for (const el of talk.querySelectorAll("[data-row]")) hide(el)
  // It tells before the next frame is painted. The list may draw a row later than it is given one.
  const comes = new MutationObserver((changes) => {
    for (const node of changes.flatMap(({ addedNodes }) => [...addedNodes]))
      if (node instanceof Element)
        for (const el of node.matches("[data-row]") ? [node] : node.querySelectorAll("[data-row]")) hide(el)
  })
  comes.observe(talk, { childList: true, subtree: true })
  const over = setTimeout(() => comes.disconnect(), ms)
  return () => {
    clearTimeout(over)
    comes.disconnect()
  }
}

type Point = [x: number, y: number]

/**
 * To its place from `from` px beside it, or to `to`: it is over at the side before it is up. `grown` px of the way to
 * the side are no part of the arc, but go with what grows meanwhile.
 */
function arc([x, y]: Point, [toX, toY]: Point = [0, 0], grown = 0, px = 0): Keyframe[] {
  return Array.from({ length: PIECES + 1 }, (_, i) => {
    const over = 1 - along(ease.out, i / PIECES)
    // Of a parabola that begins level: how much is left of the height when `over` is left to the side.
    const up = ROUND * (1 - (1 - Math.sqrt(over)) ** 2) + (1 - ROUND) * over
    return { translate: `${toX + (x - toX) * over + grown * over}px ${toY + (y + px - toY) * up - px * over}px` }
  })
}

type Timing = { ms: number; inFrames: number; px: number }
/** The talk goes up by `px` meanwhile, in the same time. */
export type Glide = { px: number; ms: number }

const isIn = (what: Element | null, part: Element) => what !== null && part.contains(what)

/** A card keeps its size. One that is something else in the talk, as a video, comes out of the place of its card. */
function moving(card: Element, from: DOMRect, timing: Timing): () => void {
  const to = card.getBoundingClientRect()
  const way = arc([from.left - to.left, from.top - to.top], [0, 0], 0, timing.px)
  if (Math.abs(to.height - from.height) <= SAME) {
    // One that is wider in the talk opens to that, or it would hang out of the screen at first.
    const more = Math.max(0, to.width - from.width)
    if (more === 0) return () => animate(card, way, timing)
    // The last part of a message is in a box with its time, and a video in one that opens. They have no corners.
    let itself = card
    while (itself.matches('[data-slot="sent-last"], [data-slot="sent-media"]') && itself.firstElementChild)
      itself = itself.firstElementChild
    const corner = getComputedStyle(itself).borderTopLeftRadius
    const narrow = { clipPath: `inset(0px ${more}px 0px 0px round ${corner})`, easing: GLIDE }
    const wide = { clipPath: `inset(0px 0px 0px 0px round ${corner})` }
    return () => {
      animate(card, way, timing)
      animate(card, [narrow, wide], timing) // by itself, see `growing`
    }
  }
  const small = { scale: from.height / to.height, opacity: 0, transformOrigin: "0 0", easing: GLIDE }
  const there = { scale: 1, opacity: 1, transformOrigin: "0 0" }
  return () => {
    animate(card, way, timing)
    animate(card, [small, there], timing)
  }
}

/**
 * What an App tells was a line, half as high as its card: the card grows out of that. The line's words go first, and its
 * ground and icon once the card is there, as wide as that by then.
 */
function unfolding(card: Element, { box: from, line }: LeavingNote, timing: Timing): () => void {
  const to = card.getBoundingClientRect()
  // The last part of a message is in a box with its time, which stands before it.
  const { left } = (card.querySelector('[data-slot="attached-file"]')?.parentElement ?? card).getBoundingClientRect()
  const scale = from.height / to.height
  const way = arc([from.left - left, from.top - to.top], [0, 0], (left - to.left) * (1 - scale), timing.px)
  const small = { scale, opacity: 0, transformOrigin: "0 0", easing: GLIDE }
  const there = { scale: 1, transformOrigin: "0 0" }
  // The one of the line comes to stand on that of the card.
  const icon = line.firstElementChild?.firstElementChild
  const toIcon = card.querySelector('[data-slot="attached-file"]')?.firstElementChild?.getBoundingClientRect()
  const lines = document.createElement("div")
  lines.dataset.slot = "shared-notes"
  lines.inert = true
  lines.style.cssText = `position:absolute;left:0;top:0;width:${from.width}px;padding:0;transform-origin:0 0`
  lines.append(line)
  return () => {
    animate(card, way, timing)
    animate(card, [small, { opacity: 0, offset: READ }, { opacity: 1, offset: SEEN }, there], timing)
    card.before(lines) // under it
    const own = lines.getBoundingClientRect()
    const corner = getComputedStyle(line).borderTopLeftRadius
    const more = Math.max(0, from.width - (to.right - left) * scale)
    const begins = {
      scale: 1,
      opacity: 1,
      clipPath: `inset(0px 0px 0px 0px round ${corner})`,
      easing: GLIDE,
    }
    const stays = { opacity: 1, offset: HELD }
    const gone = { opacity: 0, clipPath: `inset(0px ${more}px 0px 0px round ${corner})`, offset: SEEN }
    const ends = { scale: 1 / scale, opacity: 0, clipPath: gone.clipPath }
    animate(
      lines,
      arc([from.left - own.left, from.top - own.top], [left - own.left, to.top - own.top], 0, timing.px),
      timing,
    )
    const goes = animate(lines, [begins, stays, gone, ends], timing)
    for (const word of lines.querySelectorAll("span, b, [data-slot='shared-note-remove']"))
      animate(word, [{ opacity: 1 }, { opacity: 0, offset: READ }, { opacity: 0 }], timing)
    if (icon && toIcon) {
      const x =
        (middle(toIcon) - left) * scale - (middle(icon.getBoundingClientRect()) - lines.getBoundingClientRect().left)
      animate(icon, [{ translate: "0 0", easing: GLIDE }, { translate: `${x}px 0` }], timing)
    }
    goes.onfinish = goes.oncancel = () => lines.remove()
  }
}

const middle = ({ left, width }: DOMRect) => left + width / 2

/** The small one is cut to a square: what is cut off comes as it grows. */
function growing(
  tile: Element,
  { box: from, picture }: Pick<Leaving["parts"][number], "box"> & { picture?: HTMLCanvasElement | undefined },
  timing: Timing,
): () => void {
  const to = tile.getBoundingClientRect()
  const corner = Number.parseFloat(getComputedStyle(tile).borderTopLeftRadius) || 0
  const scale = Math.max(from.width / to.width, from.height / to.height)
  const x = (to.width - from.width / scale) / 2
  const y = (to.height - from.height / scale) / 2
  const way = arc([from.left - x * scale - to.left, from.top - y * scale - to.top], [0, 0], 0, timing.px)
  const small = { scale, transformOrigin: "0 0", easing: GLIDE }
  const there = { scale: 1, transformOrigin: "0 0" }
  const square = { clipPath: `inset(${y}px ${x}px round ${corner / scale}px)`, easing: GLIDE }
  const whole = { clipPath: `inset(0px 0px round ${corner}px)` }
  return () => {
    const flight = animate(tile, way, timing)
    animate(tile, [small, there], timing)
    // By itself: a browser moves nothing without the page's own thread in an animation that cuts as well.
    animate(tile, [square, whole], timing)
    if (picture && isOnItsWay(tile)) cover(tile, picture, flight)
  }
}

const isOnItsWay = (tile: Element) => tile.querySelector('[data-slot="skeleton"]') !== null

/** A copy of the one in the composer lies over the one here until that is drawn. */
function cover(tile: Element, copy: HTMLCanvasElement, flight: Animation) {
  if (copy.width === 0) return
  // The room under it is another one, and put after it, once the node has the message.
  copy.style.cssText = "position:absolute;z-index:1;inset:0;width:100%;height:100%;object-fit:cover"
  tile.append(copy)
  const uncover = () => {
    if (flight.playState !== "finished" || isOnItsWay(tile)) return
    watch.disconnect()
    const remove = () => copy.remove()
    void (tile.querySelector("img")?.decode() ?? Promise.resolve()).then(remove, remove)
  }
  const watch = new MutationObserver(uncover)
  watch.observe(tile, { childList: true, subtree: true })
  flight.onfinish = uncover
}
