type Last = { picture: string; of: string }

/** How something that moves looked when it was last left on this device: as many as `most`, in memory only. */
export class LastPictures {
  readonly #most: number
  /** The latest last. */
  readonly #lasts = new Map<string, Last>()

  constructor(most: number) {
    this.#most = most
  }

  #drop(id: string) {
    const last = this.#lasts.get(id)
    if (last) URL.revokeObjectURL(last.picture)
    this.#lasts.delete(id)
  }

  /** `of`: what a picture has to be like to stand in for it later. */
  async keep(id: string, of: string, copy: Promise<Blob | undefined>): Promise<void> {
    const blob = await copy.catch(() => undefined)
    if (!blob) return
    this.#drop(id)
    this.#lasts.set(id, { picture: URL.createObjectURL(blob), of })
    const [oldest] = this.#lasts.keys()
    if (this.#lasts.size > this.#most && oldest !== undefined) this.#drop(oldest)
  }

  /** Undefined too when it is another one now: it would jump once the first picture comes. */
  of(id: string, of: string): string | undefined {
    const last = this.#lasts.get(id)
    return last?.of === of ? last.picture : undefined
  }
}
