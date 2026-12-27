import { MOST_VIEW_STATE, viewStateSize } from "@veynode/protocol"

import { RpcError } from "./bridge"

export type State = Record<string, unknown> | null

/** Where the state of one App is kept. */
export type StateBox = { read: () => Promise<State>; write: (state: State) => Promise<void> }

/** An App that waits longer for what it kept starts without it, and keeps nothing this time. */
const LONGEST_MS = 3000

/** The App knows by these a state that is never kept from one that it can say again later. */
const NEVER = -32602
const NOT_NOW = -32603

/**
 * What an App has us keep of what the person did in it, and gets back when it starts again (`ui/set-view-state` of the
 * spec). One is written at a time, and only the newest waits: an App may say it at each touch.
 */
export class ViewState {
  private readonly box: StateBox
  private early: Promise<State | undefined> | undefined
  private writing: Promise<void> | undefined
  private next: { state: State; done: Promise<void> } | undefined
  /** The App that runs was told what is kept. Else it would write over what it has not seen. */
  private isKnown = false

  constructor(box: StateBox) {
    this.box = box
  }

  /** Its page begins to load: what is kept is there by the time it asks. */
  prepare() {
    this.isKnown = false
    this.early = this.read()
  }

  /** Undefined: it cannot be read now. Each start reads it anew, as another device may have changed it. */
  async open(): Promise<{ state: State; maxBytes: number } | undefined> {
    this.isKnown = false
    const reading = this.early ?? this.read()
    this.early = undefined
    const state = await reading
    this.isKnown = state !== undefined
    return state === undefined ? undefined : { state, maxBytes: MOST_VIEW_STATE }
  }

  /** Done once this one, or a newer one, is kept. */
  save(state: unknown): Promise<void> {
    if (!this.isKnown) throw new RpcError(NOT_NOW, "Nothing can be kept now")
    if (state !== null && (typeof state !== "object" || Array.isArray(state)))
      throw new RpcError(NEVER, "The state is an object, or null")
    if (viewStateSize(state) > MOST_VIEW_STATE) throw new RpcError(NEVER, "View state too large")
    const said = state as State
    if (this.next) {
      this.next.state = said
      return this.next.done
    }
    if (!this.writing) return this.write(said)
    const next = { state: said, done: Promise.resolve() }
    next.done = this.writing
      .catch(() => {})
      .then(() => {
        this.next = undefined
        return this.write(next.state)
      })
    this.next = next
    return next.done
  }

  private write(state: State): Promise<void> {
    const writing = this.box
      .write(state)
      .catch((e: Error) => {
        throw new RpcError(NOT_NOW, e.message)
      })
      .finally(() => {
        if (this.writing === writing) this.writing = undefined
      })
    this.writing = writing
    return writing
  }

  private async read(): Promise<State | undefined> {
    let timer: ReturnType<typeof setTimeout> | undefined
    const late = new Promise<undefined>((resolve) => {
      timer = setTimeout(() => resolve(undefined), LONGEST_MS)
    })
    const found = async () => {
      // What it said last before it loaded again counts.
      await (this.next?.done ?? this.writing)?.catch(() => {})
      return this.box.read()
    }
    try {
      return await Promise.race([found(), late])
    } catch {
      return undefined
    } finally {
      clearTimeout(timer)
    }
  }
}
