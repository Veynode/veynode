/** What an App wants the person to have as files (`ui/download-file`): those it hands over, and those it only names. */
export type Download = File | { uri: string }

const MOST_FILES = 16
/** File systems take 255 bytes. */
const LONGEST_NAME = 80
/** Folders, what Windows does not take, and what is not seen or turns the letters after it around. */
// oxlint-disable-next-line no-control-regex -- these are what a name must not have
const NOT_IN_NAMES = /[\\/:*?"<>|\u0000-\u001f\u007f-\u009f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g

type Json = Record<string, unknown>
const isObject = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v)

/** Undefined: one of them is no file, so none counts. */
export function downloadsOf(contents: unknown): Download[] | undefined {
  if (!Array.isArray(contents) || contents.length === 0 || contents.length > MOST_FILES) return undefined
  const files = contents.map((one: unknown) => {
    if (!isObject(one)) return undefined
    if (one.type === "resource") return fileOfResource(one.resource)
    return one.type === "resource_link" && typeof one.uri === "string" ? { uri: one.uri } : undefined
  })
  return files.every((file) => file !== undefined) ? files : undefined
}

/** A resource with its text, or its bytes in base64. */
export function fileOfResource(resource: unknown): File | undefined {
  if (!isObject(resource)) return undefined
  const { uri, text, blob, mimeType } = resource
  const content = typeof text === "string" ? text : typeof blob === "string" ? bytesOf(blob) : undefined
  if (content === undefined) return undefined
  return new File([content], nameOf(uri), { type: typeof mimeType === "string" ? mimeType : "" })
}

/** The pictures in a message, which have no names of their own. What is none is left out. */
export function picturesOf(content: unknown, name: string): File[] {
  if (!Array.isArray(content)) return []
  return content.slice(0, MOST_FILES).flatMap((one: unknown) => {
    if (!isObject(one) || one.type !== "image" || typeof one.data !== "string") return []
    const type = typeof one.mimeType === "string" ? one.mimeType : ""
    const ending = /^image\/(png|jpeg|gif|webp)$/.exec(type)?.[1]
    const bytes = ending && bytesOf(one.data)
    return bytes ? [new File([bytes], `${name}.${ending}`, { type })] : []
  })
}

/** The files on the disk that a message names, by their addresses. Whether they may be had is for the node to say. */
export function filesNamedIn(content: unknown): string[] {
  if (!Array.isArray(content)) return []
  return content
    .slice(0, MOST_FILES)
    .flatMap((one: unknown) =>
      isObject(one) && one.type === "resource_link" && typeof one.uri === "string" && one.uri.startsWith("file:")
        ? [one.uri]
        : [],
    )
}

function bytesOf(base64: string): Uint8Array<ArrayBuffer> | undefined {
  try {
    return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))
  } catch {
    return undefined
  }
}

/** The last part of its address. */
function nameOf(uri: unknown): string {
  const path = typeof uri === "string" ? uri.split(/[?#]/, 1)[0]!.replace(/^[a-z][\w+.-]*:/i, "") : ""
  const last = path.split("/").findLast(Boolean) ?? ""
  const name = decoded(last)
    .replace(NOT_IN_NAMES, "-")
    .replace(/^[.\s]+|[.\s]+$/g, "")
  if (name.length <= LONGEST_NAME) return name || "download"
  const ending = /\.\w{1,10}$/.exec(name)?.[0] ?? ""
  return name.slice(0, LONGEST_NAME - ending.length) + ending
}

function decoded(part: string): string {
  try {
    return decodeURIComponent(part)
  } catch {
    return part
  }
}
