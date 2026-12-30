import type { Token } from "../diff/highlight"

/**
 * A command as it is written, where a flag goes to the next line as a whole and does not break after its hyphens. Only
 * one that is longer than a line breaks within. `tokens`: its colours, which together spell it.
 */
export function CommandWords({ command, tokens }: { command: string; tokens?: Token[] | undefined }) {
  let index = 0
  let used = 0
  /** The next so many letters, each part in its colour. */
  const coloured = (length: number) => {
    const parts = []
    for (let left = length; tokens && left > 0;) {
      const { content, color } = tokens[index]!
      const part = content.slice(used, used + left)
      parts.push(
        <span key={`${index} ${used}`} style={{ color }}>
          {part}
        </span>,
      )
      left -= part.length
      used += part.length
      if (used === content.length) {
        index += 1
        used = 0
      }
    }
    return parts
  }
  return command.split(/(\s+)/).map((word, at) => {
    const words = tokens ? coloured(word.length) : word
    return word.startsWith("-") ? (
      <span key={at} data-slot="command-flag">
        {words}
      </span>
    ) : (
      <span key={at}>{words}</span>
    )
  })
}
