import { MODIFIERS } from "@veynode/protocol/keys"

import { type Press, pressOf } from "./keys"

const BITS: Partial<Record<string, number>> = {
  ...{ AltLeft: MODIFIERS.Alt, ControlLeft: MODIFIERS.Control, MetaLeft: MODIFIERS.Meta, ShiftLeft: MODIFIERS.Shift },
}
const KEYS: Partial<Record<string, [key: string, keyCode: number]>> = {
  ...{ AltLeft: ["Alt", 18], ControlLeft: ["Control", 17], MetaLeft: ["Meta", 91], ShiftLeft: ["Shift", 16] },
  ...{ Escape: ["Escape", 27], Tab: ["Tab", 9], Enter: ["Enter", 13] },
  ...{ Backspace: ["Backspace", 8], Delete: ["Delete", 46] },
  ...{ ArrowLeft: ["ArrowLeft", 37], ArrowUp: ["ArrowUp", 38] },
  ...{ ArrowRight: ["ArrowRight", 39], ArrowDown: ["ArrowDown", 40] },
}
/** A key that is held repeats so often, as on a keyboard. */
const REPEAT_MS = 80

const isModifier = (code: string) => code in BITS

/** The key a character is on. A soft keyboard may say only the character, and shortcuts are heard by the key. */
export function keyOf(character: string): Pick<Press, "code" | "keyCode"> {
  const upper = character.toUpperCase()
  if (/^[A-Z]$/.test(upper)) return { code: `Key${upper}`, keyCode: upper.charCodeAt(0) }
  if (/^\d$/.test(character)) return { code: `Digit${character}`, keyCode: character.charCodeAt(0) }
  return { code: character === " " ? "Space" : "", keyCode: character === " " ? 32 : 0 }
}

/**
 * The keys of the row that a page has on a touch screen: see `TouchKeys`. A modifier that was tapped is down until the
 * next key or click, which it is for.
 */
export class PageKeys {
  /** The word that an input method still makes goes before a key of the row that comes after it. */
  finishWord: (() => void) | undefined
  #page: { isMac: boolean; tell: (method: string, params: object) => void }
  #waiting: readonly string[] = []
  /** Under a finger, each with what repeats it. */
  #under = new Map<readonly string[], ReturnType<typeof setInterval> | undefined>()
  #held: readonly string[] = []
  #listeners = new Set<() => void>()

  constructor(page: { isMac: boolean; tell: (method: string, params: object) => void }) {
    this.#page = page
  }

  readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener)
    return () => void this.#listeners.delete(listener)
  }
  /** All that are down. */
  readonly held = (): readonly string[] => this.#held
  #changed(): void {
    this.#held = [...this.#waiting, ...[...this.#under.keys()].flat()]
    for (const listener of this.#listeners) listener()
  }

  /** Those that are down for what comes next, as `Input` of the DevTools protocol counts them. */
  bits(): number {
    return this.#held.reduce((bits, code) => bits | (BITS[code] ?? 0), 0)
  }
  #key(code: string, down: boolean, repeat = false): void {
    const [key, keyCode] = KEYS[code] ?? [code, 0]
    const press = { key, code, keyCode, repeat, location: isModifier(code) ? 1 : 0 }
    const none = { altKey: false, ctrlKey: false, metaKey: false, shiftKey: false }
    this.#page.tell("Input.dispatchKeyEvent", pressOf(down, { ...press, ...none }, this.bits(), this.#page.isMac))
  }

  readonly hold = (code: string): void => {
    this.finishWord?.()
    const isHeld = this.#waiting.includes(code)
    this.#waiting = isHeld ? this.#waiting.filter((one) => one !== code) : [...this.#waiting, code]
    this.#changed()
    this.#key(code, !isHeld)
  }
  readonly press = (codes: readonly string[]): void => {
    this.finishWord?.()
    for (const code of codes) this.#key(code, true)
    for (const code of codes.toReversed()) this.#key(code, false)
    this.used()
  }
  /** They are down until what it returns is called. */
  readonly down = (codes: readonly string[]): (() => void) => {
    const last = codes.at(-1)
    if (last === undefined) return () => {}
    this.finishWord?.()
    const own = [...codes]
    // From now on they are the finger's.
    this.#waiting = this.#waiting.filter((code) => !own.includes(code))
    this.#under.set(own, isModifier(last) ? undefined : setInterval(() => this.#key(last, true, true), REPEAT_MS))
    this.#changed()
    for (const code of own) this.#key(code, true)
    return () => {
      // All of them may have been let go of by then.
      if (!this.#under.has(own)) return
      clearInterval(this.#under.get(own))
      this.#under.delete(own)
      this.#changed()
      for (const code of own.toReversed()) this.#key(code, false)
      if (!isModifier(last)) this.used()
    }
  }
  /** What they were held for has come. */
  used(): void {
    const codes = this.#waiting
    if (codes.length === 0) return
    this.#waiting = []
    this.#changed()
    for (const code of codes) this.#key(code, false)
  }
  /** Nobody is there any more who would. */
  release(): void {
    const codes = this.#held
    for (const timer of this.#under.values()) clearInterval(timer)
    this.#under.clear()
    this.#waiting = []
    if (codes.length === 0) return
    this.#changed()
    for (const code of codes) this.#key(code, false)
  }
}
