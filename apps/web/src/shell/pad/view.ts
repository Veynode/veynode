/** On a picture, from 0 to 1 on each side. */
export type Place = { x: number; y: number }
export type Size = { width: number; height: number }
/** How large the picture is drawn (1: one px for each of its own) and where its corner is, in px of its frame. */
export type View = { scale: number; left: number; top: number }

/** The pointer keeps this share of the frame between itself and each edge, as long as the picture goes on there. */
const MARGIN = 0.25
/** Two fingers make the picture so many times as large as all of it is, or as large as it is by itself. */
const CLOSEST = 4

const ratios = (frame: Size, picture: Size) => [frame.width / picture.width, frame.height / picture.height] as const
/** The scale at which all of it is seen. */
export const wholeScale = (frame: Size, picture: Size) => Math.min(...ratios(frame, picture))
/** The scale at which it leaves nothing of the frame empty. */
export const fullScale = (frame: Size, picture: Size) => Math.max(...ratios(frame, picture))

/**
 * The part of the picture to show, so that the pointer is seen. It moves only as far as it has to; when the scale
 * changes, the pointer stays where it is. `keeps`: it is drawn at just that scale, also where all of it would be larger.
 */
export function lookAt(frame: Size, picture: Size, at: Place, scale: number, last?: View, keeps = false): View {
  const least = keeps ? 0 : wholeScale(frame, picture)
  const now = Math.max(least, Math.min(scale, Math.max(1, fullScale(frame, picture), last?.scale ?? 0)))
  const corner = (room: number, length: number, part: number, before: number | undefined) => {
    const size = length * now
    if (size <= room) return (room - size) / 2
    const pointer = before === undefined || !last ? room / 2 : before + part * length * last.scale
    const seen = Math.max(room * MARGIN, Math.min(room * (1 - MARGIN), pointer))
    return Math.max(room - size, Math.min(0, seen - part * size))
  }
  return {
    scale: now,
    left: corner(frame.width, picture.width, at.x, last?.left),
    top: corner(frame.height, picture.height, at.y, last?.top),
  }
}

/** The picture moved by so many px, and so many times as large, around `middle`: no edge of it comes into the frame. */
export function moveView(
  frame: Size,
  picture: Size,
  view: View,
  x: number,
  y: number,
  by: number,
  middle: Place,
): View {
  const least = wholeScale(frame, picture)
  const scale = Math.max(least, Math.min(view.scale * by, Math.max(1, least * CLOSEST)))
  const corner = (room: number, length: number, before: number, moved: number, around: number) => {
    const size = length * scale
    if (size <= room) return (room - size) / 2
    const at = around + moved - ((around - before) * scale) / view.scale
    return Math.max(room - size, Math.min(0, at))
  }
  return {
    scale,
    left: corner(frame.width, picture.width, view.left, x, middle.x - x),
    top: corner(frame.height, picture.height, view.top, y, middle.y - y),
  }
}

/** So near an edge of the frame, as a share of it, a mouse takes the picture along. */
const EDGE = 0.15

/**
 * The picture after a mouse has gone from one place in its frame to another: near an edge, and on its way there, it
 * brings in what the frame leaves out on that side, and all of it by the time it is at the edge.
 */
export function pushView(frame: Size, picture: Size, view: View, from: Place, to: Place): View {
  const corner = (room: number, length: number, before: number, a: number, b: number) => {
    const size = length * view.scale
    if (size <= room || a === b) return before
    const band = room * EDGE
    /** What is left of the way to the edge, of what was left. */
    const left = (was: number, is: number) => (was <= 0 ? 0 : Math.max(0, Math.min(band, is)) / Math.min(band, was))
    return b < a ? before * left(a, b) : room - size + (before + size - room) * left(room - a, room - b)
  }
  return {
    scale: view.scale,
    left: corner(frame.width, picture.width, view.left, from.x, to.x),
    top: corner(frame.height, picture.height, view.top, from.y, to.y),
  }
}

export type Box = { x: number; y: number; width: number; height: number }

/** What of the picture is seen: `part` in px of its own, and `place` in px of the frame. Without a view all of it is. */
export function seenOf(frame: Size, picture: Size, view: View | undefined): { part: Box; place: Box } {
  const scale = view?.scale ?? wholeScale(frame, picture)
  const along = (room: number, length: number, corner = (room - length * scale) / 2) => {
    const from = Math.max(0, corner)
    return { from, size: Math.min(room, corner + length * scale) - from, start: (from - corner) / scale }
  }
  const [x, y] = [along(frame.width, picture.width, view?.left), along(frame.height, picture.height, view?.top)]
  return {
    part: { x: x.start, y: y.start, width: x.size / scale, height: y.size / scale },
    place: { x: x.from, y: y.from, width: x.size, height: y.size },
  }
}

/** Hardly larger than all of it: that is what the person means then. */
export const NEARLY = 1.03
/** So near to an edge of the frame a mouse pulls in what is behind it, up to so many px in a ms. */
const EDGE_PX = 40
const PULL = 1.2

/** With its corner there, or as near to that as leaves nothing of the frame empty that could be filled. */
function placed(frame: Size, picture: Size, { scale, left, top }: View): View {
  const corner = (room: number, size: number, at: number) =>
    size <= room ? (room - size) / 2 : Math.max(room - size, Math.min(0, at))
  return {
    scale,
    left: corner(frame.width, picture.width * scale, left),
    top: corner(frame.height, picture.height * scale, top),
  }
}

/** So many times larger, with what is at this px of the frame still there. Undefined: all of it is seen. */
export function zoomedAt(frame: Size, picture: Size, view: View | undefined, at: Place, by: number): View | undefined {
  const least = wholeScale(frame, picture)
  const last = view ?? placed(frame, picture, { scale: least, left: 0, top: 0 })
  const scale = Math.min(last.scale * by, Math.max(1, fullScale(frame, picture)))
  // Two fingers begin with little, and would never get past this.
  if (scale <= least * (by > 1 ? 1 : NEARLY)) return undefined
  const grown = scale / last.scale
  return placed(frame, picture, {
    scale,
    left: at.x - (at.x - last.left) * grown,
    top: at.y - (at.y - last.top) * grown,
  })
}

export const panned = (frame: Size, picture: Size, view: View, { x, y }: Place): View =>
  placed(frame, picture, { ...view, left: view.left + x, top: view.top + y })

/** How fast a mouse at this px of a side pulls the picture, in px for each ms: the faster the nearer to the edge. */
export function pullOf(room: number, at: number): number {
  const edge = Math.min(EDGE_PX, room / 4)
  const near = (gap: number) => Math.max(0, Math.min(1, 1 - gap / edge)) ** 2
  return PULL * (near(at) - near(room - at))
}
