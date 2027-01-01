import type { ThemeSource } from "./code-theme"
import type { Coloured, Colours } from "./coloured"

export type Question = { extension: string; text: string; theme?: ThemeSource | undefined }
export type Answer = Colours | undefined
/** `growing`: more of the text is coming. */
type Job = Question & { growing: boolean; done: ((coloured: Coloured | undefined) => void)[] }

let startWorker: (() => Worker) | undefined
let worker: Worker | undefined
/** What is being coloured now. The others wait here and not in the worker, where they could not be taken back. */
let current: Job | undefined
const waiting: Job[] = []
const REST_MS = 30_000
let resting: ReturnType<typeof setTimeout> | undefined

/** From now on `highlight-worker.ts` colours code, started with this. Without it, and where it fails, the page does. */
export function highlightWith(start: () => Worker): void {
  startWorker = start
}

/** So many texts are kept with their colours: one that is drawn anew, such as to write in it, has them at once. */
const KEPT = 3
let kept: { extension: string; theme: string | undefined; coloured: Coloured }[] = []

/** The colours of a text that was coloured a moment ago. */
export const colouredBefore = (extension: string, text: string, theme?: ThemeSource): Coloured | undefined =>
  kept.find((one) => one.extension === extension && one.theme === theme?.id && one.coloured.text === text)?.coloured

/** A text with its colours; undefined if it stays plain. */
export function colourLater(
  extension: string,
  text: string,
  growing = false,
  theme?: ThemeSource,
): Promise<Coloured | undefined> {
  const known = colouredBefore(extension, text, theme)
  if (known) return Promise.resolve(known)
  return new Promise((done) => {
    const same = (job: Job) => job.extension === extension && job.theme?.id === theme?.id && job.text === text
    let shared = current && same(current) ? current : undefined
    // Only a newer version of a growing block can supersede it. A file or
    // finished block waiting for the same colours still needs its answer.
    let count = 0
    for (const job of waiting) {
      if (same(job)) shared = job
      else if (job.growing && job.extension === extension && job.theme?.id === theme?.id && text.startsWith(job.text)) {
        for (const finish of job.done) finish(undefined)
        continue
      }
      waiting[count++] = job
    }
    waiting.length = count
    if (shared) {
      shared.growing &&= growing
      shared.done.push(done)
      return
    }
    waiting.push({ extension, text, growing, theme, done: [done] })
    next()
  })
}

function next(): void {
  if (current) return
  clearTimeout(resting)
  current = waiting.shift()
  if (!current) return rest()
  const { extension, text, theme } = current
  worker ??= started()
  if (worker) worker.postMessage({ extension, text, theme } satisfies Question)
  else
    import("./highlight-engine")
      .then(({ colour }) => colour(extension, text, theme))
      .then(answer, () => answer(undefined))
}

/** With its languages it has some 30 MB in Safari, for as long as it is there. */
function rest(): void {
  resting = setTimeout(() => {
    worker?.terminate()
    worker = undefined
  }, REST_MS)
}

function answer(colours: Answer): void {
  const job = current
  if (!job) return
  current = undefined
  const coloured = colours ? { ...colours, text: job.text } : undefined
  if (coloured && !job.growing)
    kept = [{ extension: job.extension, theme: job.theme?.id, coloured }, ...kept].slice(0, KEPT)
  for (const finish of job.done) finish(coloured)
  next()
}

function started(): Worker | undefined {
  if (!startWorker) return undefined
  try {
    const one = startWorker()
    one.addEventListener("message", ({ data }: MessageEvent<Answer>) => answer(data))
    // It could not be loaded, or may not run here.
    one.addEventListener("error", () => {
      one.terminate()
      withoutWorker()
      if (current) waiting.unshift(current)
      current = undefined
      next()
    })
    return one
  } catch {
    withoutWorker()
    return undefined
  }
}

function withoutWorker(): void {
  startWorker = undefined
  worker = undefined
}
