import { attach, type Attachment, attachPictured } from "@veynode/chat/log"
import type { WindowSaid, WindowShot } from "@veynode/protocol"
import { toast } from "@veynode/ui"
import { useEffect, useEffectEvent, useRef } from "react"

import { nodes } from "../../data/node"
import { NEW_CHAT, unsent } from "../../data/unsent"
import { windowBridge } from "../../data/web"
import { landingOf } from "../../shell/fly-in"
import { tell } from "../../shell/tell"
import { useAppNavigator } from "../../navigation"
import { useOpenSession } from "./session-link"

/** By then the node has given up on the words in the window. */
const TEXT_MS = 15_000

/** The picture flies into its card, which waits for it with an empty place. */
async function land(shot: string, chat: string, one: Attachment): Promise<void> {
  const bridge = windowBridge()
  const landing = await landingOf(chat, one)
  if (!landing) return void (await bridge?.land(shot, undefined))
  const { x, y, width, height } = landing.box
  await bridge?.land(shot, { x, y, width, height }).catch(() => {})
  landing.arrive()
}

/**
 * Both Command or Ctrl keys were pressed in another app: the window there goes along with the next words. In the chat that is
 * open, however long the person was in the other app, or else in a new one.
 */
export function useFrontWindow(startNew: () => void) {
  const navigator = useAppNavigator()
  const open = useOpenSession()
  /** Who waits for the words of which picture. */
  const waiting = useRef(new Map<string, (text: string | undefined) => void>())

  const take = useEffectEvent(({ shot, app, picture, problem }: WindowShot) => {
    if (!picture) return void toast.error(problem)
    const isChat = nodes.view().sessions.some(({ id, agent }) => id === open && agent !== undefined)
    const chat = open !== undefined && isChat ? open : NEW_CHAT
    if (chat === NEW_CHAT) startNew()
    else {
      if (navigator.getState().overlays.length > 0) navigator.closeOverlay()
      document.querySelector<HTMLElement>(`[data-chat="${CSS.escape(chat)}"] textarea`)?.focus({ preventScroll: true })
    }
    const { mimeType, data } = picture
    const file = new File([Uint8Array.fromBase64(data)], `${app}.${mimeType === "image/png" ? "png" : "jpg"}`, {
      type: mimeType,
    })
    const made = attach(file)
    // Until the words are there it is the window without them.
    const shown = made.then((pictures) => attachPictured({ app, text: "" }, pictures))
    const isThere = unsent.addComing(chat, app, shown).then(async () => {
      await land(shot, chat, (await shown)[0]!)
      const title = nodes.view().sessions.find(({ id }) => id === chat)?.title
      toast.offer(`${app} was added`, "Move", () => navigator.openOverlay("move-window", { param: chat }), {
        sticker: "picture",
        detail: title ? `To ${title}` : "To a new chat",
      })
    }, tell)
    const { promise, resolve } = Promise.withResolvers<string | undefined>()
    waiting.current.set(shot, resolve)
    setTimeout(resolve, TEXT_MS, undefined)
    const whole = promise.then(async (words) => {
      waiting.current.delete(shot)
      // Its card is drawn anew then, and the picture has to have come into that one.
      await isThere
      return words ? attachPictured({ app, text: words }, await made).slice(0, 1) : []
    })
    void shown.then(([one]) => unsent.addComing(chat, app, whole, one ? { to: one } : {})).catch(() => {})
  })

  useEffect(() => {
    const bridge = windowBridge()
    if (!bridge) return
    return bridge.listen((said: WindowSaid) => {
      if (!("command" in said)) return
      if (said.command === "shot") take(said)
      else if (said.command === "shot-text") waiting.current.get(said.shot)?.(said.text)
    })
  }, [])
}
