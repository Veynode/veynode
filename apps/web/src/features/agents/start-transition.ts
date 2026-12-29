import { duration, wayMs } from "@veynode/ui"
import { flushSync } from "react-dom"

/**
 * From the page where a chat is started to the chat: the composer goes down to its place and the first
 * message rises out of it (app.css, "Starting a chat"). `change` shows the chat, and `chat` is the one it is in the page
 * (`data-chat`). A browser without view transitions shows it at once. Resolves when all is in its place: what is shown
 * by then has to stay until that.
 */
export async function startTransition(chat: string, change: () => void): Promise<void> {
  const show = () => writingOn(chat, change)
  const bottomOf = (what: string) => document.querySelector(what)?.getBoundingClientRect().bottom ?? 0
  if (!("startViewTransition" in document)) return show()
  const root = document.documentElement
  root.dataset.starting = ""
  const transition = document.startViewTransition(() => {
    const page = `[data-chat="${CSS.escape(chat)}"]`
    const from = bottomOf(`${page} [data-slot="composer-editor"]`)
    show()
    const to = bottomOf(`${page} [data-slot="transcript"] [aria-posinset="1"] [data-slot="message-content"]`)
    root.style.setProperty("--starting-way", `${wayMs(from - to, duration.glide)}ms`)
  })
  // The browser may skip the movement (a hidden tab); the chat is shown all the same.
  transition.ready.catch(() => {})
  await transition.finished.catch(() => {})
  delete root.dataset.starting
  root.style.removeProperty("--starting-way")
}

/** The page of `chat` takes the place of one that looks the same: it has to be whole in its first frame (Talk.tsx). */
export function takeOver(chat: string, change: () => void): void {
  const root = document.documentElement
  root.dataset.taken = ""
  writingOn(chat, change)
  delete root.dataset.taken
}

/** Who writes goes on in the composer that comes. Not on a phone, whose keyboard goes away to show the talk. */
function writingOn(chat: string, change: () => void): void {
  const before = document.activeElement
  const writes = before instanceof HTMLTextAreaElement && before.dataset.slot === "composer-editor"
  // From the end: what did not arrive comes back before what was written since.
  const behind = writes ? before.value.length - before.selectionEnd : 0
  flushSync(change)
  if (!writes || before.isConnected || matchMedia("(pointer: coarse)").matches) return
  const next = document.querySelector<HTMLTextAreaElement>(
    `[data-chat="${CSS.escape(chat)}"] [data-slot="composer-editor"]`,
  )
  if (!next) return
  next.focus({ preventScroll: true })
  const at = next.value.length - behind
  next.setSelectionRange(at, at)
}
