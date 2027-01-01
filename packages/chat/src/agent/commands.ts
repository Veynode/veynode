import { type Command, NAME_END, oneOf } from "@veynode/protocol"
import { createContext } from "react"

const FIRST = /^\s*\/(\S+)\s*/

/** The command the words start with, if it is one. */
export function commandIn(text: string, commands: Command[]): string | undefined {
  const name = FIRST.exec(text)?.[1]
  return commands.some((command) => command.name === name) ? name : undefined
}

// The composer and the messages share the agent's list across edits.
const patterns = new WeakMap<Command[], RegExp>()
const names = new WeakMap<Command[], Set<string>>()

/**
 * Where the words have a command, with its slash: any of them at the start, and elsewhere those that the agent knows by
 * name (`named`).
 */
export function commandsIn(text: string, commands: Command[], named = commands): { from: number; to: number }[] {
  if (commands.length === 0 || !text.includes("/")) return []
  let pattern = patterns.get(commands)
  if (!pattern) {
    pattern = new RegExp(`(?<!\\S)/(${oneOf(commands.map(({ name }) => name))})${NAME_END}`, "g")
    patterns.set(commands, pattern)
  }
  let known = named === commands ? undefined : names.get(named)
  if (named !== commands && !known) {
    known = new Set(named.map(({ name }) => name))
    names.set(named, known)
  }
  let first: number | undefined
  const found = []
  for (const { 0: all, 1: name, index } of text.matchAll(pattern)) {
    if (known && !known.has(name!)) {
      first ??= text.search(/\S/)
      if (index !== first) continue
    }
    found.push({ from: index, to: index + all.length })
  }
  return found
}

/** The commands of the agent, for the prompts that name one. */
export const CommandsContext = createContext<Command[]>([])

/**
 * What comes after `/clear`, or `/new` and `/reset` as Claude Code also calls it. Empty for the command alone, undefined
 * for any other words, and where the agent has a command of that name itself.
 */
export function askedAfresh(text: string, commands: Command[]): string | undefined {
  const [, name, words] = /^\s*\/(clear|new|reset)(?!\S)([\s\S]*)$/i.exec(text) ?? []
  return commands.some((command) => command.name === name?.toLowerCase()) ? undefined : words?.trim()
}

/** Puts a command before the words, in the place of another: agents know one only at the start. */
export function withCommand(text: string, name: string, commands: Command[]): string {
  const words = commandIn(text, commands) === undefined ? text.trimStart() : text.replace(FIRST, "")
  return `/${name} ${words}`
}
