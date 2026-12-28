import { WEB, type WebPointer, type WebSight } from "@veynode/protocol"

import type { DesktopStore } from "../../../data/desktop"
import type { WebStore } from "../../../data/web"
import { ackOf, canDecode, type Player, playerOn, readFrame } from "../../../shell/frames"
import { isVideo, pictureOf } from "../web/page"

/** The page may be on its way to another place, such as the window of `vn desktop`. */
const AGAIN_MS = 1_000

const decoder = new TextDecoder()

/** What draws on the canvas of a card, for as long as that is there: one peek after another, and the last picture stays. */
export type Eye = {
  player: Player
  /** For the peek that is on. */
  decoded?: ((generation: number, sequence: number, waited: number) => void) | undefined
  shown?: (() => void) | undefined
  failed?: (() => void) | undefined
}

export function eyeOn(canvas: HTMLCanvasElement, onShown: () => void): Eye {
  const eye: Eye = {
    player: playerOn(canvas, {
      decoded: (...of) => eye.decoded?.(...of),
      shown: () => {
        eye.shown?.()
        onShown()
      },
      failed: () => eye.failed?.(),
    }),
  }
  return eye
}

type OnPage = { sight: (sight: WebSight) => void; pointer: (pointer: WebPointer) => void }

/** Draws the page of a tab, small, as long as the agent uses it. Whoever shows that page keeps it. What it gives ends it. */
export function peekPage(
  web: WebStore,
  tab: { sessionId: string; id: string },
  size: { width: number; height: number },
  eye: Eye,
  on: OnPage,
): () => void {
  const { player } = eye
  let films = canDecode()
  let isOver = false
  let next: ReturnType<typeof setTimeout> | undefined
  let newest = 0
  let close = () => {}
  const begin = () => {
    // What comes now may number its frames as what came before.
    player.restart()
    newest = 0
    let isGone = false
    const again = () => {
      if (isGone || isOver) return
      isGone = true
      close()
      next = setTimeout(begin, AGAIN_MS)
    }
    const link = web.watch(
      tab.sessionId,
      tab.id,
      { ...size, ...(films && { form: "video" as const }) },
      {
        hear: (kind, payload) => {
          if (kind === WEB.text) {
            const { method, params } = JSON.parse(decoder.decode(payload)) as { method: string; params: never }
            if (method === "Veynode.sight") on.sight(params)
            else if (method === "Veynode.pointer") on.pointer(params)
          } else if (isVideo(kind)) {
            const frame = isOver || isGone ? undefined : readFrame(payload)
            if (frame) player.play(frame)
          } else if (kind === WEB.picture)
            pictureOf(payload).then(
              ({ number, picture }) => {
                if (isOver) return picture.close()
                drawn(number)
                // Two are read side by side, and the simpler one is through first.
                if (number < newest) return picture.close()
                newest = number
                player.draw(picture)
              },
              () => {},
            )
        },
        closed: again,
        gone: () => void (isGone = true),
        moved: () => {},
      },
    )
    const drawn = (number: number) => link.send(JSON.stringify({ method: "Veynode.drawn", params: { number } }))
    eye.decoded = (_generation, sequence) => drawn(sequence)
    // This browser cannot show it: pictures it can.
    eye.failed = () => {
      films = false
      again()
    }
    close = link.close
    link.opened.catch(again)
  }
  begin()
  return () => {
    isOver = true
    clearTimeout(next)
    eye.decoded = eye.failed = undefined
    close()
    player.restart()
  }
}

/** Draws the screen of a computer, which goes with the agent from one display to another. What it gives ends that. */
export function peekScreen(desktop: DesktopStore, eye: Eye): () => void {
  const { player } = eye
  let isOver = false
  const link = desktop.open(
    { control: false, comesBack: true },
    {
      opened: () => {},
      paused: () => player.restart(),
      hear: (bytes) => {
        const frame = isOver ? undefined : readFrame(bytes)
        if (frame) player.play(frame)
      },
      closed: () => void (isOver = true),
    },
  )
  const end = () => {
    eye.decoded = eye.shown = eye.failed = undefined
    if (!isOver) link.close()
    isOver = true
    // The next stream may number its frames as this one did. The last picture stays.
    player.restart()
  }
  eye.decoded = (generation, sequence, waited) => link.send(ackOf(generation, sequence, waited))
  eye.shown = link.shown
  eye.failed = end
  return end
}
