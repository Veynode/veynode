import type { PromptContent, VideoLook } from "@veynode/protocol"

/** In px: twice what it is drawn at. */
const MOST_WIDTH = 960
/** Of a video with a lot in each second, the picture is from so early that about this much is read for it. */
const MOST_READ = 2 * 1024 * 1024

/** What a video looks like: how large and long it is, and a picture out of it. */
type Film = { look: VideoLook; picture: Blob }

/**
 * Reads that from a video at this address, from the few parts of it that the browser needs for it. A browser that cannot
 * read a video does not always say so: it throws after `most` ms.
 */
export async function filmFrom(src: string, bytes: number, most: number): Promise<Film> {
  const video = document.createElement("video")
  const until = (event: string) =>
    new Promise<void>((resolve, reject) => {
      video.addEventListener(event, () => resolve(), { once: true })
      video.addEventListener("error", () => reject(new Error("This browser cannot read this video")), { once: true })
      setTimeout(() => reject(new Error("No picture came")), most)
    })
  video.muted = true
  video.playsInline = true
  video.preload = "metadata"
  try {
    const isRead = until("loadedmetadata")
    video.src = src
    await isRead
    const { videoWidth: width, videoHeight: height, duration } = video
    if (!width) throw new Error("There are no pictures in it that this browser knows")
    const isThere = until("seeked")
    // The very first is often black, or an empty page.
    const long = Number.isFinite(duration) ? duration : 0
    video.currentTime = Math.min(1, long / 4, (long * MOST_READ) / bytes)
    await isThere
    const scale = Math.min(1, MOST_WIDTH / width)
    const canvas = document.createElement("canvas")
    canvas.width = Math.round(width * scale)
    canvas.height = Math.round(height * scale)
    canvas.getContext("2d")!.drawImage(video, 0, 0, canvas.width, canvas.height)
    const picture = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("No picture came"))), "image/jpeg", 0.8),
    )
    return { look: { width, height, ...(long > 0 && { seconds: long }) }, picture }
  } finally {
    // It goes on loading otherwise.
    video.removeAttribute("src")
    video.load()
  }
}

/** `src`: its picture, as an address that goes with it. */
export type SentFilm = { look: VideoLook; src: string }

/** Of the videos that were added here, as long as they are in a composer or on their way. */
const films = new WeakMap<PromptContent, SentFilm>()

/** So that a video has its room and its picture from the moment it is sent, before the node can say anything of it. */
export const filmOf = (content: PromptContent): SentFilm | undefined => films.get(content)

/** Adding one does not wait longer for it. One without it is a card until the node has it. */
const ADDS_MS = 1500

export async function keepFilm(content: PromptContent, file: Blob): Promise<void> {
  const address = URL.createObjectURL(file)
  try {
    const { look, picture } = await filmFrom(address, file.size, ADDS_MS)
    const data = new Uint8Array(await picture.arrayBuffer()).toBase64()
    films.set(content, { look, src: `data:${picture.type};base64,${data}` })
  } catch {
    // The node may know what it looks like all the same.
  } finally {
    URL.revokeObjectURL(address)
  }
}
