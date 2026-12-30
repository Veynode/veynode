/** Has a sticker do what it does, once, as its control is pointed at or pressed. Never as it is drawn. */
import "./actions.css"

const CONTROL = 'a, button, [data-slot="item"], [data-slot="sidebar-menu-button"]'
const STICKER = 'svg[data-sticker]:not([data-sticker="face"])'

function play(sticker: Element) {
  // Off and on again with a layout between, or one that is playing would not start over.
  sticker.removeAttribute("data-play")
  sticker.getBoundingClientRect()
  sticker.setAttribute("data-play", "")
  // Taken off after: one that is hidden and shown again would play once more.
  Promise.all(sticker.getAnimations({ subtree: true }).map((animation) => animation.finished)).then(
    () => sticker.removeAttribute("data-play"),
    () => {},
  )
}

/** The control `target` is in, or the sticker itself where it is in none. */
const holderOf = (target: EventTarget | null) =>
  target instanceof Element ? (target.closest(CONTROL) ?? target.closest(STICKER)) : null

const playIn = (holder: Element) =>
  holder.matches(STICKER) ? play(holder) : holder.querySelectorAll(STICKER).forEach(play)

/**
 * Says of each event whether the mouse is elsewhere than at the one before. What scrolls or is drawn under a resting
 * pointer comes with the same place again, and nothing is known of the first.
 */
export function mouseTrail() {
  let last: { clientX: number; clientY: number } | undefined
  return ({ clientX, clientY }: { clientX: number; clientY: number }): boolean => {
    const moved = !!last && (Math.abs(clientX - last.clientX) >= 1 || Math.abs(clientY - last.clientY) >= 1)
    last = { clientX, clientY }
    return moved
  }
}

/** For the whole page. Returns how to stop. */
export function listenToStickers(): () => void {
  const listening = new AbortController()
  const options = { capture: true, passive: true, signal: listening.signal }
  const moved = mouseTrail()
  // Before the move itself, a pointer that enters something says so: from where it was, it has come to another place.
  document.addEventListener(
    "pointermove",
    (event) => {
      if (event.pointerType === "mouse") moved(event)
    },
    options,
  )
  document.addEventListener(
    "pointerover",
    (event) => {
      const { pointerType, target, relatedTarget } = event
      if (pointerType !== "mouse" || !moved(event)) return
      const holder = holderOf(target)
      if (holder && !(relatedTarget instanceof Node && holder.contains(relatedTarget))) playIn(holder)
    },
    options,
  )
  // A finger or a key: at the click, not as a scroll begins under it. The mouse has had its turn.
  document.addEventListener(
    "click",
    (event) => {
      if ((event as PointerEvent).pointerType === "mouse") return
      const holder = holderOf(event.target)
      if (holder) playIn(holder)
    },
    options,
  )
  return () => listening.abort()
}
