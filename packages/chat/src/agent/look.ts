import { mediaType, readSelection } from "@veynode/protocol"

import type { Attachment } from "./attachments"
import { readPrompt } from "./prompt-text"
import type { SentText } from "./timeline"

/** Larger ones would take a phone long to draw. */
const MOST_TEXT = 1_000_000
/** What a browser says of a file with words in it. Of many with code it says nothing. */
const TEXT = /^(?:text\/|application\/(?:json|xml|yaml|x-yaml|x-sh|javascript|toml)$)/

/** As what something that is not sent yet opens, beside a picture. It is asked for each card, so it reads no file. */
export function looksAs({ name, size, content }: Attachment): "text" | "media" | undefined {
  if (content.type === "text") {
    const selection = readSelection(content.text)
    // A window may be only its picture.
    return selection && "app" in selection && !selection.text ? undefined : "text"
  }
  if (content.type === "path") return mediaType(content.path) ? "media" : undefined
  if (content.type !== "file") return undefined
  if (mediaType(name)) return "media"
  return content.mimeType && TEXT.test(content.mimeType) && size > 0 && size <= MOST_TEXT ? "text" : undefined
}

/** The words of one, as they are in the talk once it is sent. Undefined for one without any. */
export function wordsIn({ content }: Attachment): Pick<SentText, "as" | "text"> | undefined {
  if (content.type === "text") return readPrompt(content.text).files[0]?.opens
  if (content.type !== "file") return undefined
  return { as: "text", text: new TextDecoder().decode(Uint8Array.fromBase64(content.data)) }
}
