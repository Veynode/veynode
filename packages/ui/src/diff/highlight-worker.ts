import { colour } from "./highlight-engine"
import type { Answer, Question } from "./highlight-queue"

/** Colours code beside the page, which goes on meanwhile: see `highlightInWorker`. It gets one text at a time. */
addEventListener("message", ({ data: { extension, text, theme } }: MessageEvent<Question>) => {
  // Colouring makes fresh typed arrays for each answer. Its own incremental
  // state stays in the worker, so the page can take ownership of these buffers.
  const answer = (colours: Answer) => {
    if (!colours) return postMessage(undefined)
    const { starts, upTo, pieces } = colours
    postMessage(colours, { transfer: [starts.buffer, upTo.buffer, pieces.buffer] })
  }
  // A language that did not load leaves the code plain.
  colour(extension, text, theme).then(answer, () => answer(undefined))
})
