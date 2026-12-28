import type { PastSession } from "@veynode/protocol"

const TEMPORARY = /^(\/private)?\/(tmp|var\/folders)(\/|$)|[/\\]Temp([/\\]|$)/i
/** A home folder, or a disk. */
const TOO_WIDE = /^(\/|\/root|\/(Users|home)(\/[^/]+)?|[a-z]:[/\\]?(Users([/\\][^/\\]+)?)?)[/\\]?$/i
/** In a folder that programs keep for themselves, such as the empty ones for chats without a folder. */
const HIDDEN = /[/\\]\./

/** The folders of these chats that somebody works in, each once, in the order of the chats. */
export const foldersIn = (chats: Pick<PastSession, "cwd">[]): string[] =>
  [...new Set(chats.map(({ cwd }) => cwd))].filter((path) => ![TEMPORARY, TOO_WIDE, HIDDEN].some((no) => no.test(path)))
