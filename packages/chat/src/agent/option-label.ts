import type { PermissionOption } from "@veynode/protocol"

const AGAIN = "Yes, and don't ask again for "

/**
 * An answer's words, shorter where the card says the rest. Claude Code and Codex repeat the command, which
 * is shown right above. What is allowed from then on is never left out: a scope that is not that command
 * stays, and so does every sentence that is not known here.
 */
export function labelOf(name: string, command?: string): string {
  if (!name.startsWith(AGAIN)) return name
  const scope = name.slice(AGAIN.length)
  // Both allow what starts with the command, not only the command.
  const repeats =
    command !== undefined && (scope === `${command} commands` || scope === `commands that start with \`${command}\``)
  return `Always allow ${repeats ? "commands like this" : scope}`
}

/** A plain yes and no are worded as everywhere else in the app, whichever words the agent has for them. */
const YES = ["Yes", "Allow"]
const NO = ["No", "Reject", "Deny"]

/** So long a word fits into half of a card on a phone. */
const SHORT = 14

export type Answers = {
  /** In the order they stand in: yes for good first, and at the end what the person most likely wants. */
  shown: { option: PermissionOption; label: string; isMain: boolean }[]
  /** So many at the start are yes for good, and stand apart from the others. */
  apart: number
  /** The others are a short yes and no, side by side also on a phone. */
  isPair: boolean
}

/** How the answers stand in the card. */
export function answersOf(options: PermissionOption[], command?: string): Answers {
  const main = options.find(({ kind }) => kind === "allow_once") ?? options[0]
  const place = (option: PermissionOption) => (option === main ? 2 : option.kind === "allow_always" ? 0 : 1)
  const isYes = ({ kind, name }: PermissionOption) => kind === "allow_once" && YES.includes(name)
  const isNo = ({ kind, name }: PermissionOption) => kind === "reject_once" && NO.includes(name)
  // Only as a pair: a lone "No" stands beside sentences that begin with "Yes".
  const isPlain = options.some(isYes) && options.some(isNo)
  const wordOf = (option: PermissionOption) =>
    isPlain && isYes(option) ? "Allow" : isPlain && isNo(option) ? "Deny" : labelOf(option.name, command)
  const shown = options
    .toSorted((a, b) => place(a) - place(b))
    .map((option) => ({ option, label: wordOf(option), isMain: option === main }))
  const apart = options.filter((option) => place(option) === 0).length
  const others = shown.slice(apart)
  return { shown, apart, isPair: others.length <= 2 && others.every(({ label }) => label.length <= SHORT) }
}
