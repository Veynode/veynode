import { type FileContent, mediaType } from "@veynode/protocol"

/** The page unpacks and reads it, on a phone too. */
const MOST_WORKBOOK = 16 * 1024 * 1024

const isWorkbook = (path: string) => /\.xls[xm]$/i.test(path)

/** The files that the page reads by itself, by how their names end. Many are a zip under another name. */
const READ = {
  workbook: /\.xls[xm]$/i,
  pdf: /\.pdf$/i,
  zip: /\.(zip|jar|apk|ipa|whl|vsix|xpi)$/i,
}
export type ReadAs = keyof typeof READ

export const readAs = (path: string): ReadAs | undefined =>
  (Object.keys(READ) as ReadAs[]).find((as) => READ[as].test(path))

/** One of these. An older computer does not say how large it is. Some have no byte that a text would not have. */
export function readIn(file: FileContent, path: string): { as: ReadAs; version: string; bytes: number } | undefined {
  const as = readAs(path)
  if (!as || (file.kind !== "other" && file.kind !== "text") || !file.bytes) return undefined
  if (as === "workbook" && file.bytes > MOST_WORKBOOK) return undefined
  return { as, version: file.version, bytes: file.bytes }
}

export type MediaFile = Extract<FileContent, { kind: "media" }>

/** A video or a sound in it. The node calls a large one `other`, which it is for a page that needs all of it at once. */
export function mediaIn(file: FileContent, path: string): MediaFile | undefined {
  if (file.kind === "media") return file
  const mimeType = mediaType(path)
  if (file.kind !== "other" || file.why !== "size" || file.bytes === undefined || mimeType === undefined)
    return undefined
  return { kind: "media", version: file.version, mimeType, bytes: file.bytes }
}

/** Why nothing is shown of a file. Undefined where something is. */
export function noPreview(file: FileContent, path: string): string | undefined {
  if (file.kind === "missing") return "This file is not there any more"
  if (file.kind !== "other") return undefined
  if (isWorkbook(path) && file.bytes !== undefined && file.bytes > MOST_WORKBOOK)
    return "This spreadsheet is too large to show"
  if (file.why === "format") return "No preview for this file"
  const type = mediaType(path)
  return type === undefined ? "This picture is too large to show" : tooLargeToPlay(type)
}

export const tooLargeToPlay = (mimeType: string): string =>
  `This ${mimeType.startsWith("audio/") ? "sound" : "video"} is too large to show`
