import { duration, ease } from "@veynode/ui"

import { cardName, type Leaving } from "../room/leaving"
import { animate, curve, slide, still } from "./use-glide"

/** A message that took longer to come has nothing to do with it any more. */
const SOON_MS = 5000
/** A card is as high in the talk as in the composer, but for its border. */
const SAME = 8

const GLIDE = curve(ease.out)

/**
 * A sent message comes out of the composer: the words rise from where they stood, and each picture and card from its own
 * place there. A picture grows from its small one.
 */
export function lift(row: Element, words: Element, left: Leaving | undefined, inFrame: boolean) {
  const content = row.querySelector('[data-slot="message-content"]')
  if (!content || still()) return
  const bubble = content.querySelector('[data-slot="bubble"]')
  const pictures = [...content.querySelectorAll('[data-slot="sent-pictures"] > [data-slot="picture-tile"]')]
  const cards = [...content.children].filter(
    (part) => !part.matches('[data-slot="sent-pictures"]') && !isIn(bubble, part),
  )
  const parts = left && performance.now() - left.at < SOON_MS ? left.parts : []
  const fromPictures = parts.filter(({ picture }) => picture)
  const fromCards = parts.filter(({ picture }) => !picture)
  const flights: (() => void)[] = []
  /** What nobody knows the place of goes with the words, as what an App said. */
  const rest: Element[] = bubble ? [[...content.children].find((part) => isIn(bubble, part)) ?? bubble] : []
  if (pictures.length === fromPictures.length)
    for (const [i, tile] of pictures.entries()) flights.push(growing(tile, fromPictures[i]!, inFrame))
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
      flights.push(moving(card, from!.box, inFrame))
    }
  } else rest.push(...cards)
  const said = bubble ?? rest.at(-1)
  if (said) {
    const b = said.getBoundingClientRect()
    const w = words.getBoundingClientRect()
    const from = `${w.left + 4 - b.left}px ${w.top + w.height / 2 - (b.top + b.height / 2)}px`
    for (const part of rest) flights.push(() => animate(part, slide(from, GLIDE), { ms: duration.pop * 1000, inFrame }))
  }
  // Everything is measured before anything moves.
  for (const fly of flights) fly()
}

const isIn = (what: Element | null, part: Element) => what !== null && part.contains(what)

/** A card keeps its size. One that is something else in the talk, as a video, comes out of the place of its card. */
function moving(card: Element, from: DOMRect, inFrame: boolean): () => void {
  const to = card.getBoundingClientRect()
  const translate = `${from.left - to.left}px ${from.top - to.top}px`
  const ms = duration.glide * 1000
  if (Math.abs(to.height - from.height) <= SAME) {
    // One that is wider in the talk opens to that, or it would hang out of the screen at first.
    const more = Math.max(0, to.width - from.width)
    if (more === 0) return () => animate(card, slide(translate, GLIDE), { ms, inFrame })
    // The last part of a message is in a box with its time, and a video in one that opens. They have no corners.
    let itself = card
    while (itself.matches('[data-slot="sent-last"], [data-slot="sent-media"]') && itself.firstElementChild)
      itself = itself.firstElementChild
    const corner = getComputedStyle(itself).borderTopLeftRadius
    const small = { translate, clipPath: `inset(0px ${more}px 0px 0px round ${corner})`, easing: GLIDE }
    const there = { translate: "0 0", clipPath: `inset(0px 0px 0px 0px round ${corner})` }
    return () => animate(card, [small, there], { ms, inFrame })
  }
  const small = { translate, scale: from.height / to.height, opacity: 0, transformOrigin: "0 0", easing: GLIDE }
  const there = { translate: "0 0", scale: 1, opacity: 1, transformOrigin: "0 0" }
  return () => animate(card, [small, there], { ms, inFrame })
}

/** The small one is cut to a square: what is cut off comes as it grows. */
function growing(tile: Element, { box: from, picture }: Leaving["parts"][number], inFrame: boolean): () => void {
  const to = tile.getBoundingClientRect()
  const corner = Number.parseFloat(getComputedStyle(tile).borderTopLeftRadius) || 0
  const scale = Math.max(from.width / to.width, from.height / to.height)
  const x = (to.width - from.width / scale) / 2
  const y = (to.height - from.height / scale) / 2
  const small = {
    translate: `${from.left - x * scale - to.left}px ${from.top - y * scale - to.top}px`,
    scale,
    clipPath: `inset(${y}px ${x}px round ${corner / scale}px)`,
    transformOrigin: "0 0",
    easing: GLIDE,
  }
  const there = { translate: "0 0", scale: 1, clipPath: `inset(0px 0px round ${corner}px)`, transformOrigin: "0 0" }
  return () => {
    const flight = animate(tile, [small, there], { ms: duration.glide * 1000, inFrame })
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
