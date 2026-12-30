import { type Moving, sprung } from "@veynode/ui"

type Point = { x: number; y: number }
type Size = { width: number; height: number }
export type Box = Size & { left: number; top: number }

/**
 * Where the window over the talk is: at which side, and how far down, from 0 at the top to 1 at the bottom. `size`: how
 * wide, against what it is by itself, if the person has chosen that.
 */
export type FloatPlace = { side: "left" | "right"; at: number; size?: number | undefined }

export function readPlace(saved: unknown): FloatPlace {
  const { side, at, size } = (saved ?? {}) as Record<string, unknown>
  return {
    side: side === "left" ? "left" : "right",
    at: typeof at === "number" ? clamp(at, 0, 1) : 0,
    size: typeof size === "number" && size > 0 ? size : undefined,
  }
}

const clamp = (value: number, least: number, most: number) => Math.max(least, Math.min(most, value))

/** So long it would have gone on, in ms, had nobody stopped it. */
const GLIDES = 180
/** This near the top or the bottom it goes all the way. */
const NEAR = 28

/**
 * Where a window goes that is let go: to the side that is nearest to where it was on its way to, at the height it had
 * there. `isAway`: it was pushed over the edge, with more than half of it. A throw is enough for that at the side where it
 * was (`side`): one from the other side ends at this one. `speed`: in px a ms.
 */
export function landing(
  box: Box,
  speed: Point,
  room: Box,
  side: "left" | "right",
): { side: "left" | "right"; at: number; isAway: boolean } {
  const now = box.left + box.width / 2 - room.left
  const x = now + speed.x * GLIDES
  const to = x < room.width / 2 ? "left" : "right"
  const isOver = (at: number) => at < 0 || at > room.width
  const free = Math.max(1, room.height - box.height)
  const y = clamp(box.top + speed.y * GLIDES - room.top, 0, free)
  return {
    side: to,
    at: y < NEAR ? 0 : y > free - NEAR ? 1 : y / free,
    isAway: isOver(x) && (to === side || isOver(now)),
  }
}

/** Between the window and what is around it, in px. */
export const GAP = 12
/** The bar over what it shows, with its line. */
const BAR = 33
/** The talk is as wide as this at most, in the middle. */
const TALK = 800

/** The shape of what is shown: its width by its height. */
export type Form = { shape: number }
/** Its width in px, by whether it is wider than high, or upright. `fills`: as far as it grows by itself beside the talk. */
const WIDTHS = {
  wide: { wide: 320, phone: 180, fills: 460, least: 160, most: 960 },
  upright: { wide: 240, phone: 150, fills: 320, least: 130, most: 480 },
}
const widthsOf = ({ shape }: Form) => WIDTHS[shape > 1 ? "wide" : "upright"]

/** An App is drawn as large as in the talk itself, and then made smaller: so it has the room that it was made for. */
export const APP_WIDTH = 400
const APP_HEIGHT = 480
/** One that is lower than this has not drawn yet what it is for. */
const APP_LEAST = 160

/** How high an App is drawn, by what it says of itself, if it has. */
export const appHeight = (said: number | null | undefined) => (said ? clamp(said, APP_LEAST, APP_HEIGHT) : APP_HEIGHT)
/** What has not said yet how large it is. */
export const PICTURE: Form = { shape: 16 / 10 }
/** A page or a screen that is narrower or wider than these is not shown whole: the window would be a sliver. */
const NARROWEST = 9 / 21
const WIDEST = 21 / 9
/** The window of a page or a screen has its shape, so that all of it is seen. */
export const pageForm = (page: Size | undefined): Form =>
  page ? { shape: clamp(page.width / page.height, NARROWEST, WIDEST) } : PICTURE

/**
 * How wide the window is. Until the person chooses, it takes the empty room beside the talk where that is enough for it,
 * and so covers nothing.
 */
export function widthOf(form: Form, isPhone: boolean, size: number | undefined, room: Size | undefined): number {
  const of = widthsOf(form)
  const own = isPhone ? of.phone : of.wide
  if (!room) return own
  const beside = (room.width - TALK) / 2 - 2 * GAP
  const wanted = size !== undefined ? own * size : isPhone ? own : clamp(beside, own, of.fills)
  return fit(form, wanted, room)
}

/** As near to this width as the room allows. */
export function fit(form: Form, width: number, room: Size): number {
  const { least, most } = widthsOf(form)
  const fits = Math.min(most, room.width - 2 * GAP, (room.height - BAR) * form.shape)
  return Math.round(Math.max(Math.min(least, fits), Math.min(width, fits)))
}

/** The other way round: what is kept of a width that the person chose. */
export const sizeOf = (form: Form, isPhone: boolean, width: number) =>
  width / widthsOf(form)[isPhone ? "phone" : "wide"]

/** Where it is at rest in its room, that wide: its corner at the top left. */
export function homeOf({ side, at }: FloatPlace, width: number, { shape }: Form, room: Box): Point {
  return {
    x: side === "left" ? room.left + GAP : room.left + room.width - GAP - width,
    y: room.top + at * (room.height - heightFor(width, shape)),
  }
}

export const heightFor = (width: number, shape: number) => BAR + width / shape

const FRAME_MS = 1000 / 60
const PACE = 0.015

/** The way home from `from`, a place for each frame. It sets off with the speed of the finger. */
export function wayHome(from: Point, speed: Point): { translate: string[]; duration: number } {
  let x: Moving = { at: from.x, speed: speed.x }
  let y: Moving = { at: from.y, speed: speed.y }
  const translate = [`${from.x}px ${from.y}px`]
  while (translate.length < 60 && Math.hypot(x.at, y.at) + Math.hypot(x.speed, y.speed) * FRAME_MS > 0.5) {
    x = sprung(x, 0, PACE, FRAME_MS)
    y = sprung(y, 0, PACE, FRAME_MS)
    translate.push(`${x.at.toFixed(1)}px ${y.at.toFixed(1)}px`)
  }
  translate.push("0px 0px")
  return { translate, duration: (translate.length - 1) * FRAME_MS }
}
