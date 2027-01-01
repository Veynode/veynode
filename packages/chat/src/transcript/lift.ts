import { duration, ease, wayMs } from "@veynode/ui"

import { cardName, type Leaving, type LeavingNote } from "../room/leaving"
import { animate, curve, slide, still } from "./use-glide"

/** A message that took longer to come has nothing to do with it any more. */
const SOON_MS = 5000
/** A card is as high in the talk as in the composer, but for its border. */
const SAME = 8

const GLIDE = curve(ease.out)
/** After this part of its way a line has become its card. */
const SEEN = 0.5
/** And after this one its words are gone, and those of the card come. */
const READ = 0.12
/** Its ground stays under the card until then, or both would be pale. */
const HELD = 0.35

/**
 * A sent message comes out of the composer: the words rise from where they stood, and each picture and card from its own
 * place there. A picture grows from its small one. In a talk that is still short it goes far, and takes longer for that.
 */
export function lift(row: Element, words: Element, left: Leaving | undefined, inFrame: boolean) {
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
  const ms = wayMs(way, duration.glide)
  /** What nobody knows the place of goes with the words. */
  const rest: Element[] = bubble ? [[...content.children].find((part) => isIn(bubble, part)) ?? bubble] : []
  if (pictures.length === fromPictures.length)
    for (const [i, tile] of pictures.entries()) flights.push(growing(tile, fromPictures[i]!, { ms, inFrame }))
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
      flights.push(moving(card, from!.box, { ms, inFrame }))
    }
  } else rest.push(...cards)
  const lines = [...notes]
  for (const card of all.filter((one) => !cards.includes(one))) {
    const i = lines.findIndex(({ name }) => name === cardName(card))
    const [note] = i < 0 ? [] : lines.splice(i, 1)
    if (note) flights.push(unfolding(card, note, { ms, inFrame }))
    else rest.push(card)
  }
  const said = bubble ?? rest.at(-1)
  if (said) {
    const b = said.getBoundingClientRect()
    const w = words.getBoundingClientRect()
    const from = `${w.left + 4 - b.left}px ${w.top + w.height / 2 - (b.top + b.height / 2)}px`
    for (const part of rest)
      flights.push(() => animate(part, slide(from, GLIDE), { ms: wayMs(way, duration.pop), inFrame }))
  }
  // Everything is measured before anything moves.
  for (const fly of flights) fly()
}

type Timing = { ms: number; inFrame: boolean }

const isIn = (what: Element | null, part: Element) => what !== null && part.contains(what)

/** A card keeps its size. One that is something else in the talk, as a video, comes out of the place of its card. */
function moving(card: Element, from: DOMRect, timing: Timing): () => void {
  const to = card.getBoundingClientRect()
  const translate = `${from.left - to.left}px ${from.top - to.top}px`
  if (Math.abs(to.height - from.height) <= SAME) {
    // One that is wider in the talk opens to that, or it would hang out of the screen at first.
    const more = Math.max(0, to.width - from.width)
    if (more === 0) return () => animate(card, slide(translate, GLIDE), timing)
    // The last part of a message is in a box with its time, and a video in one that opens. They have no corners.
    let itself = card
    while (itself.matches('[data-slot="sent-last"], [data-slot="sent-media"]') && itself.firstElementChild)
      itself = itself.firstElementChild
    const corner = getComputedStyle(itself).borderTopLeftRadius
    const narrow = { clipPath: `inset(0px ${more}px 0px 0px round ${corner})`, easing: GLIDE }
    const wide = { clipPath: `inset(0px 0px 0px 0px round ${corner})` }
    return () => {
      animate(card, slide(translate, GLIDE), timing)
      animate(card, [narrow, wide], timing) // by itself, see `growing`
    }
  }
  const small = { translate, scale: from.height / to.height, opacity: 0, transformOrigin: "0 0", easing: GLIDE }
  const there = { translate: "0 0", scale: 1, opacity: 1, transformOrigin: "0 0" }
  return () => animate(card, [small, there], timing)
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
  const small = {
    translate: `${from.left - (left - to.left) * scale - to.left}px ${from.top - to.top}px`,
    scale,
    opacity: 0,
    transformOrigin: "0 0",
    easing: GLIDE,
  }
  const there = { translate: "0 0", scale: 1, transformOrigin: "0 0" }
  // The one of the line comes to stand on that of the card.
  const icon = line.firstElementChild?.firstElementChild
  const toIcon = card.querySelector('[data-slot="attached-file"]')?.firstElementChild?.getBoundingClientRect()
  const lines = document.createElement("div")
  lines.dataset.slot = "shared-notes"
  lines.inert = true
  lines.style.cssText = `position:absolute;left:0;top:0;width:${from.width}px;padding:0;transform-origin:0 0`
  lines.append(line)
  return () => {
    animate(card, [small, { opacity: 0, offset: READ }, { opacity: 1, offset: SEEN }, there], timing)
    card.before(lines) // under it
    const own = lines.getBoundingClientRect()
    const corner = getComputedStyle(line).borderTopLeftRadius
    const more = Math.max(0, from.width - (to.right - left) * scale)
    const begins = {
      translate: `${from.left - own.left}px ${from.top - own.top}px`,
      scale: 1,
      opacity: 1,
      clipPath: `inset(0px 0px 0px 0px round ${corner})`,
      easing: GLIDE,
    }
    const stays = { opacity: 1, offset: HELD }
    const gone = { opacity: 0, clipPath: `inset(0px ${more}px 0px 0px round ${corner})`, offset: SEEN }
    const ends = {
      translate: `${left - own.left}px ${to.top - own.top}px`,
      scale: 1 / scale,
      opacity: 0,
      clipPath: gone.clipPath,
    }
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
function growing(tile: Element, { box: from, picture }: Leaving["parts"][number], timing: Timing): () => void {
  const to = tile.getBoundingClientRect()
  const corner = Number.parseFloat(getComputedStyle(tile).borderTopLeftRadius) || 0
  const scale = Math.max(from.width / to.width, from.height / to.height)
  const x = (to.width - from.width / scale) / 2
  const y = (to.height - from.height / scale) / 2
  const small = {
    translate: `${from.left - x * scale - to.left}px ${from.top - y * scale - to.top}px`,
    scale,
    transformOrigin: "0 0",
    easing: GLIDE,
  }
  const there = { translate: "0 0", scale: 1, transformOrigin: "0 0" }
  const square = { clipPath: `inset(${y}px ${x}px round ${corner / scale}px)`, easing: GLIDE }
  const whole = { clipPath: `inset(0px 0px round ${corner}px)` }
  return () => {
    const flight = animate(tile, [small, there], timing)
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
