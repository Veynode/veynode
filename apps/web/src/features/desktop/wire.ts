import type { DesktopSystem } from "@veynode/protocol"

import { type Frame, HEAD, MAGIC, messageOf, readFrame } from "../../shell/frames"
import type { Place } from "../../shell/pad/view"
import type { Sound as Heard } from "../../shell/sound/player"

/** The messages of screen-relay (its PROTOCOL.md): the head, and what the type says. */
const RECORD = 16
/** Before a sound is when it was heard. */
const SOUND_HEAD = 8
const TYPE = { input: 3, cursor: 6, sound: 8, clipboard: 7, microphone: 9, audio: 10, mask: 11 }
/** The flag of a sound that is PCM and not Opus. */
const PCM = 1

/** `pixels` undefined: the usual arrow. */
export type Cursor = {
  type: "cursor"
  width: number
  height: number
  hotX: number
  hotY: number
  pixels: Uint8Array | undefined
}
/** What that computer plays. */
export type Sound = { type: "sound" } & Heard
/** Whether that computer lets hear what it plays, and has a microphone that a page can speak into. */
export type Audio = { type: "audio"; generation: number; sound: boolean; microphone: boolean }

/** Something was copied on that computer. */
export type Copied = { type: "copied" }

/** What the engine says, as far as it is for this page. */
export function readMessage(bytes: Uint8Array): Frame | Cursor | Sound | Audio | Copied | undefined {
  if (bytes.length < HEAD) return undefined
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  if (view.getUint32(0) !== MAGIC) return undefined
  if (view.getUint8(5) === TYPE.clipboard) return { type: "copied" }
  if (bytes.length === HEAD) return undefined
  if (view.getUint8(5) === TYPE.audio) {
    const bits = view.getUint8(HEAD)
    return { type: "audio", generation: view.getUint32(8), sound: (bits & 1) !== 0, microphone: (bits & 2) !== 0 }
  }
  if (bytes.length < HEAD + 8) return undefined
  if (view.getUint8(5) === TYPE.sound)
    return { type: "sound", pcm: (view.getUint16(6) & PCM) !== 0, data: bytes.subarray(HEAD + SOUND_HEAD) }
  const [width, height] = [view.getUint16(HEAD), view.getUint16(HEAD + 2)]
  if (view.getUint8(5) !== TYPE.cursor) return readFrame(bytes)
  const pixels = bytes.subarray(HEAD + 8)
  const [hotX, hotY] = [view.getUint16(HEAD + 4), view.getUint16(HEAD + 6)]
  return { type: "cursor", width, height, hotX, hotY, pixels: pixels.length > 0 ? pixels : undefined }
}

/** Whether the sound is to come. The pictures always do. */
export function maskOf(generation: number, sound: boolean): Uint8Array {
  const view = messageOf(TYPE.mask, generation, 0, 1)
  view.setUint8(HEAD, sound ? 3 : 1)
  return new Uint8Array(view.buffer)
}

/** What the microphone here hears: PCM of 48 kHz, mono, 16 bit. */
export function speechOf(generation: number, sequence: number, pcm: Uint8Array): Uint8Array {
  const view = messageOf(TYPE.microphone, generation, sequence, pcm.length)
  view.setUint16(6, PCM)
  const bytes = new Uint8Array(view.buffer)
  bytes.set(pcm, HEAD)
  return bytes
}

export type { Place }
export type Input =
  | { type: "key"; down: boolean; key: number }
  | { type: "move"; at: Place }
  /** 1 left, 2 middle, 3 right. */
  | { type: "button"; down: boolean; button: number; at: Place }
  | { type: "wheel"; sideways: boolean; notches: number; at: Place }
  | { type: "release" }
  | { type: "text"; character: number }

const NOTCH = 120
/** In one message. */
export const MOST_NOTCHES = 10
/** So many px of a wheel are one notch, and so many lines, where a browser does not say it. */
const NOTCH_PX = 100
const NOTCH_LINES = 3
const LINE_PX = 8
/** So many px of fingers are a notch: they hold what they scroll, which that moves by one line on a Mac, else by more. */
export const slideOf = (system: DesktopSystem) => (system === "mac" ? LINE_PX : NOTCH_LINES * LINE_PX)

/** One thing the person did, as the message that tells it. */
export function inputOf(input: Input, generation: number): Uint8Array {
  const view = messageOf(TYPE.input, generation, 0, RECORD)
  const record = (type: number, code = 0, value = 0) => {
    view.setUint8(HEAD, type)
    view.setUint16(HEAD + 2, code)
    view.setInt32(HEAD + 4, value)
  }
  if (input.type === "key") record(input.down ? 1 : 2, input.key)
  else if (input.type === "move") record(3)
  else if (input.type === "button") record(input.down ? 4 : 5, input.button)
  else if (input.type === "wheel")
    record(6, input.sideways ? 1 : 0, Math.max(-MOST_NOTCHES, Math.min(MOST_NOTCHES, input.notches)) * NOTCH)
  else if (input.type === "release") record(7)
  else record(8, 0, input.character)
  if ("at" in input) {
    const unit = (part: number) => Math.round(Math.max(0, Math.min(1, part)) * 0xffff)
    view.setUint16(HEAD + 8, unit(input.at.x))
    view.setUint16(HEAD + 10, unit(input.at.y))
  }
  return new Uint8Array(view.buffer)
}

type Wheel = Pick<WheelEvent, "deltaX" | "deltaY" | "deltaMode" | "ctrlKey"> & {
  wheelDeltaX?: number | undefined
  wheelDeltaY?: number | undefined
}
/**
 * How many notches a wheel or a trackpad has gone. A Mac scrolls by one line for each, and there it goes as far as here.
 * Others take one as a click of a wheel, about three lines. A mouse on a Mac says few px for that, but `wheelDelta` is 120.
 * Two fingers that pinch come as a wheel with Control, and each bit of that says 120 too.
 */
export function notchesOf(e: Wheel, system: DesktopSystem): { x: number; y: number } {
  const inPixels = e.deltaMode === 0
  const of = (delta: number, told = 0) => {
    if (system === "mac") return inPixels ? delta / LINE_PX : delta
    if (told !== 0 && !e.ctrlKey) return -told / 120
    return delta / (inPixels ? NOTCH_PX : NOTCH_LINES)
  }
  return { x: of(e.deltaX, e.wheelDeltaX), y: of(e.deltaY, e.wheelDeltaY) }
}

/**
 * A wheel that clicks, and not two fingers on a trackpad: Chrome says 120 for each click. Safari on an iPad says three
 * times the px for both.
 */
export function isWheel({ deltaX, deltaY, wheelDeltaX = 0, wheelDeltaY = 0 }: Wheel): boolean {
  if (wheelDeltaX === 0 && wheelDeltaY === 0) return false
  if (wheelDeltaX % 120 !== 0 || wheelDeltaY % 120 !== 0) return false
  return wheelDeltaX !== -3 * deltaX || wheelDeltaY !== -3 * deltaY
}

/**
 * The key that does there what this one does here: ⌘ on a Mac's keyboard is Ctrl elsewhere. `swaps`: and the left Ctrl of
 * another keyboard is ⌘ on a Mac. The right one stays, for what a Mac does with that, such as in a terminal.
 */
export function keyThere(code: string, isMac: boolean, system: DesktopSystem, swaps: boolean): string {
  if (isMac) return system === "mac" ? code : code.replace("Meta", "Control")
  return swaps && system === "mac" && code === "ControlLeft" ? "MetaLeft" : code
}

/**
 * The letter of a shortcut, wherever the keyboard has it, when the key that goes with it for copy and paste there is
 * down. `down`: whether this key is.
 */
export function letterOf(
  e: Pick<KeyboardEvent, "key" | "code" | "metaKey" | "ctrlKey" | "altKey">,
  isMac: boolean,
  system: DesktopSystem,
  swaps: boolean,
  down: (code: string) => boolean,
): string | undefined {
  if (e.altKey || (isMac ? !e.metaKey || e.ctrlKey : !e.ctrlKey || e.metaKey)) return undefined
  if (!isMac && system === "mac" && (!swaps || down("ControlRight"))) return undefined
  if (/^[a-z]$/i.test(e.key)) return e.key.toLowerCase()
  // A keyboard without Latin letters has them where they are on others.
  return e.code.startsWith("Key") ? e.code.slice(3).toLowerCase() : undefined
}

/**
 * What to tell when a key that is no modifier goes down here: down, or up. A Mac does not say when one is let go while
 * Command is held, so it is let go at once, or it would repeat there. Told only that it is down, a Mac does not repeat it.
 */
export function tellsOf(e: Pick<KeyboardEvent, "repeat" | "metaKey">, isMac: boolean, system: DesktopSystem) {
  const tells = [true]
  if (e.repeat && system === "mac") tells.unshift(false)
  if (isMac && e.metaKey) tells.push(false)
  return tells
}

/** The keys by their place on the keyboard (`KeyboardEvent.code`), as USB numbers them. */
export const KEYS: Partial<Record<string, number>> = {}
const number = (first: number, codes: string) => codes.split(" ").forEach((code, i) => (KEYS[code] = first + i))
number(4, [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"].map((letter) => `Key${letter}`).join(" "))
number(30, [..."1234567890"].map((digit) => `Digit${digit}`).join(" "))
number(40, "Enter Escape Backspace Tab Space Minus Equal BracketLeft BracketRight Backslash")
number(51, "Semicolon Quote Backquote Comma Period Slash CapsLock F1 F2 F3 F4 F5 F6 F7 F8 F9 F10 F11 F12")
number(70, "PrintScreen ScrollLock Pause Insert Home PageUp Delete End PageDown")
number(79, "ArrowRight ArrowLeft ArrowDown ArrowUp NumLock")
number(84, "NumpadDivide NumpadMultiply NumpadSubtract NumpadAdd NumpadEnter")
number(89, "Numpad1 Numpad2 Numpad3 Numpad4 Numpad5 Numpad6 Numpad7 Numpad8 Numpad9 Numpad0 NumpadDecimal")
number(100, "IntlBackslash ContextMenu")
number(224, "ControlLeft ShiftLeft AltLeft MetaLeft ControlRight ShiftRight AltRight MetaRight")

const SIGNS: Partial<Record<string, string>> = {
  ...{ " ": "Space", "-": "Minus", "=": "Equal", "[": "BracketLeft", "]": "BracketRight", "\\": "Backslash" },
  ...{ ";": "Semicolon", "'": "Quote", "`": "Backquote", ",": "Comma", ".": "Period", "/": "Slash" },
}
/** The key a character is on, on a keyboard as in the US. A soft keyboard says only the character. */
export function codeOf(character: string): string | undefined {
  if (/^[a-z]$/i.test(character)) return `Key${character.toUpperCase()}`
  return /^\d$/.test(character) ? `Digit${character}` : SIGNS[character]
}
