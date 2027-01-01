import { type Leaving, leavingFrom } from "@veynode/chat"
import { typesOnScreen } from "@veynode/keyboard"
import { duration } from "@veynode/ui"
import { flushSync } from "react-dom"

/** Until a message is in its place (`lift`), and it is said that the agent thinks (`data-later`, both of @veynode/chat). */
const WAY_MS = (duration.travel + duration.tint) * 1000

/**
 * From the page where a chat is started to the chat, where the first message is sent as any other: it moves as those do.
 * `open` shows the chat with nothing said yet and all that was written still in its composer, and `send` sends that,
 * before anybody has seen it so. `chat` is the one it is in the page (`data-chat`). Resolves when all is in its place:
 * what is shown by then has to stay until that.
 */
export async function startChat(chat: string, open: (left: Leaving | undefined) => void, send: () => void) {
  const composer = document.querySelector(`[data-chat="${CSS.escape(chat)}"] [data-slot="composer"]`)
  // From this one: in the next its pictures are not loaded yet.
  const left = composer ? leavingFrom(composer) : undefined
  writingOn(chat, () => open(left))
  // Motion measures the composer right after this, or that would not glide down. No frame is painted until then.
  await Promise.resolve()
  flushSync(send)
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return
  await new Promise((done) => setTimeout(done, WAY_MS))
}

/** The page of `chat` takes the place of one that looks the same: it has to be whole in its first frame (Talk.tsx). */
export function takeOver(chat: string, change: () => void): void {
  const root = document.documentElement
  root.dataset.taken = ""
  writingOn(chat, change)
  delete root.dataset.taken
}

/** Who writes goes on in the composer that comes. Not with a keyboard on the screen, which goes away to show the talk. */
function writingOn(chat: string, change: () => void): void {
  const before = document.activeElement
  const writes = before instanceof HTMLTextAreaElement && before.dataset.slot === "composer-editor"
  // From the end: what did not arrive comes back before what was written since.
  const behind = writes ? before.value.length - before.selectionEnd : 0
  const isOnScreen = typesOnScreen()
  flushSync(change)
  if (!writes || before.isConnected || isOnScreen) return
  const next = document.querySelector<HTMLTextAreaElement>(
    `[data-chat="${CSS.escape(chat)}"] [data-slot="composer-editor"]`,
  )
  if (!next) return
  next.focus({ preventScroll: true })
  const at = next.value.length - behind
  next.setSelectionRange(at, at)
}
