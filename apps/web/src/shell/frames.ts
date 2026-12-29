import type { Size } from "./pad/view"
import { painterOn, sizeOf } from "./painter"

/** What every message of screen-relay begins with (its PROTOCOL.md): `NSL1 · version · type · flags · generation · sequence · length`. */
export const MAGIC = 0x4e534c31
export const HEAD = 20
const FRAME = 1
const ACK = 2
const FRAME_HEAD = 12

/** A message that goes to it, with room for `size` bytes after the head. */
export function messageOf(type: number, generation: number, sequence: number, size: number): DataView<ArrayBuffer> {
  const view = new DataView(new ArrayBuffer(HEAD + size))
  view.setUint32(0, MAGIC)
  view.setUint8(4, 1)
  view.setUint8(5, type)
  view.setUint32(8, generation)
  view.setUint32(12, sequence)
  view.setUint32(16, size)
  return view
}

/** The frame is drawn, or dropped. `waited`: how many ms after it came. */
export function ackOf(generation: number, sequence: number, waited: number): Uint8Array {
  const view = messageOf(ACK, generation, sequence, 4)
  view.setUint32(HEAD, Math.max(0, Math.round(waited * 1000)))
  return new Uint8Array(view.buffer)
}

export type Frame = {
  type: "frame"
  key: boolean
  generation: number
  sequence: number
  width: number
  height: number
  data: Uint8Array
}

/** A frame of H.264. Undefined: the message is something else. */
export function readFrame(bytes: Uint8Array): Frame | undefined {
  if (bytes.length < HEAD + FRAME_HEAD) return undefined
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  if (view.getUint32(0) !== MAGIC || view.getUint8(5) !== FRAME) return undefined
  return {
    type: "frame",
    key: (view.getUint16(6) & 1) === 1,
    generation: view.getUint32(8),
    sequence: view.getUint32(12),
    width: view.getUint16(HEAD),
    height: view.getUint16(HEAD + 2),
    data: bytes.subarray(HEAD + FRAME_HEAD),
  }
}

/** When a frame was taken, in ms by the clock of its computer. */
export const takenAt = (frame: Uint8Array): number =>
  Number(new DataView(frame.buffer, frame.byteOffset, frame.byteLength).getBigUint64(HEAD + 4)) / 1000

/** The codec's name for a decoder, from the settings a key frame starts with. */
export function codecOf(data: Uint8Array): string | undefined {
  for (let i = 0; i + 6 < data.length; i++)
    if (data[i] === 0 && data[i + 1] === 0 && data[i + 2] === 1 && (data[i + 3]! & 31) === 7)
      return `avc1.${[...data.subarray(i + 4, i + 7)].map((byte) => byte.toString(16).padStart(2, "0")).join("")}`
  return undefined
}

/** Whether this browser can show a video of a screen. It has what that takes on a page only that nobody on the way can change. */
export const canDecode = () => "VideoDecoder" in globalThis

export type Player = {
  /** Shows a frame. Throws when it cannot. */
  play: (frame: Frame) => void
  /** Shows a picture by itself, and closes it later. */
  draw: (picture: VideoFrame | ImageBitmap) => void
  /** Which frames these are: what goes there belongs to them. 0: there was none yet. */
  readonly generation: number
  /** What it shows now, as a JPEG. */
  copy: () => Promise<Blob | undefined>
  /** So wide the picture is on the page. The canvas can be smaller than the picture from then on. */
  fit: (width: number) => void
  /** What comes now is another stream, which may number its frames as the one before. The last picture stays until then. */
  restart: () => void
  close: () => void
}

/**
 * Plays the frames of a screen on a canvas. `decoded`: this frame is through the decoder, so many ms after it came.
 * `sized`: how large the next picture is, when that is new. `shown`: the first picture is there, of each stream.
 */
export function playerOn(
  canvas: HTMLCanvasElement,
  on: {
    decoded: (generation: number, sequence: number, waited: number) => void
    sized?: (size: Size) => void
    shown: () => void
    failed: (error: string) => void
  },
): Player {
  const painter = painterOn(canvas)
  let decoder: VideoDecoder | undefined
  let generation = 0
  let decoded = 0
  let shown = false
  let over = false
  /** On their way through the decoder, by the time they are given there. */
  const waiting = new Map<number, { sequence: number; at: number }>()
  /** The newest one, until the browser draws its next frame: those that came before it would not be seen. */
  let next: VideoFrame | ImageBitmap | undefined
  let painting = 0
  let size: Size | undefined

  const paint = () => {
    painting = 0
    const picture = next
    next = undefined
    if (!picture) return
    const { width, height } = sizeOf(picture)
    if (width !== size?.width || height !== size.height) on.sized?.((size = { width, height }))
    painter.paint(picture)
    if (!shown) on.shown()
    shown = true
  }
  const draw = (picture: VideoFrame | ImageBitmap) => {
    if (over) return picture.close()
    next?.close()
    next = picture
    painting ||= requestAnimationFrame(paint)
  }
  const take = (picture: VideoFrame) => {
    const own = waiting.get(picture.timestamp)
    waiting.delete(picture.timestamp)
    if (!own || over) return picture.close()
    on.decoded(generation, own.sequence, performance.now() - own.at)
    draw(picture)
  }
  const letGo = () => {
    if (decoder && decoder.state !== "closed") decoder.close()
    decoder = undefined
    waiting.clear()
  }
  return {
    draw,
    play: (frame) => {
      if (frame.generation !== generation) {
        const codec = frame.key ? codecOf(frame.data) : undefined
        if (!codec) return on.failed("The screen came in a form this browser cannot show")
        letGo()
        generation = frame.generation
        const error = ({ message }: DOMException) => {
          // It would throw at each frame that still comes.
          decoder = undefined
          on.failed(message)
        }
        decoder = new VideoDecoder({ output: take, error })
        decoder.configure({ codec, optimizeForLatency: true })
      }
      const timestamp = ++decoded
      waiting.set(timestamp, { sequence: frame.sequence, at: performance.now() })
      decoder?.decode(new EncodedVideoChunk({ type: frame.key ? "key" : "delta", timestamp, data: frame.data }))
    },
    get generation() {
      return generation
    },
    copy: painter.copy,
    fit: painter.fit,
    restart: () => {
      letGo()
      next?.close()
      next = undefined
      generation = 0
      shown = false
    },
    close: () => {
      over = true
      cancelAnimationFrame(painting)
      next?.close()
      next = undefined
      letGo()
      painter.close()
    },
  }
}
