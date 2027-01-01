/** What the person is writing a name of: a command after a slash, or what goes along after an @. */
export type Asked = {
  sign: "/" | "@"
  /** What stands there of the name, in small letters. */
  words: string
  /** The slash is the first sign: the agent runs the command. Elsewhere it only reads its name. */
  first: boolean
  /** Where it is, with its sign. */
  from: number
  to: number
}

const COMMAND = /^\/(\S*)$/
/** Not of a path. */
const NAME = /\s\/([a-z][\w:-]*)$/i
/** Not in an address, nor in a path such as `node_modules/@types`. */
const MENTION = /(?:^|[^\w@./-])@([^\s@"]*)$/

/** Undefined: the caret is not in such a name. */
export function askedAt(text: string, caret: number): Asked | undefined {
  const before = text.slice(0, caret)
  const command = COMMAND.exec(before)
  const found = command ?? NAME.exec(before) ?? MENTION.exec(before)
  if (!found) return undefined
  const words = found[1]!
  const from = caret - words.length - 1
  const rest = /^[\w./:-]*/.exec(text.slice(caret))![0]
  return {
    sign: text[from] as Asked["sign"],
    words: (words + rest).toLowerCase(),
    first: command !== null,
    from,
    to: caret + rest.length,
  }
}

/** A path as Claude Code has it after an @. */
export const pathMention = (path: string) => (/\s/.test(path) ? `@"${path}"` : `@${path}`)

/** The command after a `!` at the start, which the person runs themselves. Empty for the sign alone. */
export const shellIn = (text: string) => /^!([\s\S]*)$/.exec(text)?.[1]?.trim()

/** As it is compared: macOS may keep a letter and its accent apart. */
export const plain = (text: string) => text.normalize("NFC").toLowerCase()

/** Prefixes before other matches, each in the original order. Only prefixes can fill the menu early. */
export function bestMatches<T extends { name: string }>(all: T[], typed: string, limit = Infinity): T[] {
  if (!typed) return all.slice(0, limit)
  const first: T[] = []
  const rest: T[] = []
  for (const one of all) {
    const at = plain(one.name).indexOf(typed)
    if (at === 0) {
      first.push(one)
      if (first.length === limit) return first
    } else if (at > 0 && first.length + rest.length < limit) rest.push(one)
  }
  return first.concat(rest.slice(0, limit - first.length))
}
