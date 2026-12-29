import type { FileWanted, GivenItem, Method, Params, Results } from "@veynode/protocol"

import { holdPage } from "./page-work"

type Request = <M extends Method>(method: M, params: Params<M>) => Promise<Results[M]>

/** Files that this page has: those that were dragged into it from the computer it is on. */
export type Bag = { items: GivenItem[]; files: ReadonlyMap<string, File> }

/** Those that come to a page, the terminals and the desktops count from elsewhere. */
const FIRST_CHANNEL = 0xc0000000
const HEAD = 5

/** Gives a node the files that this page has, piece by piece as it asks for them. */
export class Gives {
  readonly #given = new Map<number, { id: string; files: Bag["files"] }>()
  #last = FIRST_CHANNEL

  constructor(
    private readonly request: Request,
    private readonly send: (channel: number, payload: Uint8Array) => void,
  ) {}

  /** For the copy `id`, until it is over. `from`: what it is asked for with. */
  open(id: string, { items, files }: Bag): { from: { channel: number; items: GivenItem[] }; close: () => void } {
    const channel = ++this.#last
    this.#given.set(channel, { id, files })
    const letGo = holdPage()
    const close = () => {
      letGo()
      if (this.#given.delete(channel)) this.request("channel/close", { channel }).catch(() => {})
    }
    return { from: { channel, items }, close }
  }

  /** The node knows nothing of the channels of the connection before. */
  online(): void {
    for (const [channel, { id }] of this.#given) this.request("disk/give", { id, channel }).catch(() => {})
  }

  async hear(channel: number, { id, path, from, bytes }: FileWanted): Promise<void> {
    const given = this.#given.get(channel)
    if (!given) return
    const answer = (isThere: boolean, rest: Uint8Array) => {
      const payload = new Uint8Array(HEAD + rest.length)
      new DataView(payload.buffer).setUint32(0, id)
      payload[4] = isThere ? 1 : 0
      payload.set(rest, HEAD)
      this.send(channel, payload)
    }
    try {
      answer(
        true,
        new Uint8Array(
          await given.files
            .get(path)!
            .slice(from, from + bytes)
            .arrayBuffer(),
        ),
      )
    } catch {
      // The browser reads none that is not as it was when it was dragged in.
      const name = path.split("/").at(-1)
      answer(false, new TextEncoder().encode(`${name} was changed or taken away while it was copied`))
    }
  }
}
