import type { DesktopHeld, DesktopPicture, DesktopShown, DesktopWindow, Params } from "@veynode/protocol"

import type { DesktopEnd, DesktopStore } from "../../data/desktop"
import { noter } from "../../data/far/connection-log"
import { routeTo } from "../../data/far/routes"
import { ackOf, canDecode, playerOn, takenAt } from "../../shell/frames"
import type { Size } from "../../shell/pad/view"
import { soundForm } from "../../shell/sound/player"
import { pictureLog } from "./picture-log"
import {
  type Audio,
  type Cursor,
  type Input,
  inputOf,
  maskOf,
  type Place,
  readMessage,
  type Sound,
  speechOf,
} from "./wire"

export type DesktopScreen = {
  send: (input: Input) => void
  /** Whether its sound is to come. At first it does not. */
  listen: (on: boolean) => void
  speak: (pcm: Uint8Array) => void
  /** Puts this into its clipboard, or gives the text that is there. */
  clipboard: (text?: string) => Promise<string>
  /** Has files follow the pointer there, as if they were dragged there. It answers whether they do. */
  carry: (files: Params<"desktop/carry">["files"], at: Place) => Promise<boolean>
  /** Lets them go, or gives them up without `at`. `copy`: what gets those of another computer to where the app wants them. */
  letGo: (at?: Place, copy?: Params<"desktop/let_go">["copy"]) => Promise<{ took: boolean; comes: boolean }>
  /** The files that are dragged there now, which end that with it. */
  take: (at: Place) => Promise<DesktopHeld>
  /** What is on it now. */
  copy: () => Promise<Blob | undefined>
  /** So wide the picture is on the page. The canvas can be smaller than the picture from then on. */
  fit: (width: number) => void
  windows: () => Promise<DesktopWindow[]>
  /** One of its windows by itself. */
  capture: (window: string) => Promise<DesktopPicture>
  close: () => void
}

type Handlers = {
  /** How large the picture is, before the first one and each one that is not as large as the one before. */
  sized: (size: Size) => void
  /** The first picture is there, or the first one after a pause. */
  shown: () => void
  /** It has ended by itself, and goes on in a moment. */
  paused: () => void
  cursor: (cursor: Cursor) => void
  /** Something was copied there. */
  copied: () => void
  opened: (there: DesktopShown) => void
  /** What it can do with sound, each time that changes. */
  audio: (audio: Audio) => void
  sound: (sound: Sound) => void
  /** It is over, and not because this page has closed it. */
  closed: (end: DesktopEnd) => void
}

/**
 * Draws the screen of a node's computer, or this display of it. With `control` it takes what the person does there.
 * `comesBack`: it does so by itself, and not in place of another page. `far`: that computer is another one.
 */
export function openScreen(
  desktop: DesktopStore,
  canvas: HTMLCanvasElement,
  {
    control,
    comesBack,
    display,
    far,
  }: { control: boolean; comesBack: boolean; display: string | undefined; far?: string | undefined },
  on: Handlers,
): DesktopScreen {
  let over = false
  let listens = false
  /** The connection, as the sound numbers it. */
  let audio: number | undefined
  let spoken = 0

  const note = noter()
  const log =
    far === undefined
      ? undefined
      : pictureLog(
          (what) => note(`${far.slice(0, 4)} ${what}`),
          () => routeTo(far),
        )
  const stop = () => {
    over = true
    log?.ended()
    player.close()
    link.close()
  }
  const fail = (error: string) => {
    if (over) return
    stop()
    on.closed({ error })
  }
  const player = playerOn(canvas, {
    decoded: (generation, sequence, waited) => link.send(ackOf(generation, sequence, waited)),
    sized: on.sized,
    shown: () => {
      link.shown()
      on.shown()
    },
    failed: fail,
  })

  const mask = () => void (audio !== undefined && !over && link.send(maskOf(audio, listens)))

  const link = desktop.open(
    { control, comesBack, sound: soundForm(), display },
    {
      opened: on.opened,
      paused: () => {
        audio = undefined
        log?.paused()
        player.restart()
        on.paused()
      },
      hear: (bytes) => {
        if (over) return
        const message = readMessage(bytes)
        if (message?.type === "cursor") on.cursor(message)
        if (message?.type === "copied") on.copied()
        if (message?.type === "sound" && listens) on.sound(message)
        if (message?.type === "audio") {
          const isFirst = audio === undefined
          audio = message.generation
          if (isFirst) mask()
          on.audio(message)
        }
        if (message?.type !== "frame") return
        log?.came(takenAt(bytes), performance.now())
        try {
          player.play(message)
        } catch (error) {
          fail(error instanceof Error ? error.message : "The screen cannot be shown")
        }
      },
      closed: (end) => {
        over = true
        log?.ended()
        player.close()
        on.closed(end)
      },
    },
  )
  if (!canDecode()) {
    const error = isSecureContext ? "This browser cannot show a desktop" : "A desktop needs a page with https"
    queueMicrotask(() => fail(error))
  }
  return {
    // Until the first picture there is nothing to point at.
    send: (input) => void (control && player.generation && !over && link.send(inputOf(input, player.generation))),
    listen: (on) => {
      listens = on
      mask()
    },
    speak: (pcm) => void (control && audio !== undefined && !over && link.send(speechOf(audio, ++spoken, pcm))),
    clipboard: link.clipboard,
    carry: link.carry,
    letGo: link.letGo,
    take: link.take,
    copy: player.copy,
    fit: player.fit,
    windows: link.windows,
    capture: link.capture,
    close: () => void (over || stop()),
  }
}
