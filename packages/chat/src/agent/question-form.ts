import type { Field, Value, Values } from "./question-fields"

/** What the form shows at first. */
export const defaultsOf = (fields: Field[]): Values =>
  Object.fromEntries(fields.flatMap(({ name, first }) => (first === undefined ? [] : [[name, first]])))

const isEmpty = (value: Value) => value === "" || (Array.isArray(value) && !value[0])

/** What the answer has: all that the form shows. Undefined: something is still to be filled in. */
export function contentOf(fields: Field[], values: Values): Values | undefined {
  const content = Object.fromEntries(
    fields.flatMap(({ name, type, first, required }) => {
      const value = values[name]
      if (value === undefined) return []
      // Where the person took out what was there, the agent has to hear it, or it takes that again.
      const isTakenOut = !required && first !== undefined && type !== "number"
      return isEmpty(value) && !isTakenOut ? [] : [[name, value]]
    }),
  )
  const isReady = Object.keys(content).length > 0 && fields.every((one) => !one.required || one.name in content)
  return isReady ? content : undefined
}

/** The words that ask for it: a choice has a whole question, the others a name. */
export const askedOf = (field: Field) => ("choices" in field ? (field.description ?? field.label) : field.label)

/** As many letters as an empty field shows on a phone. */
const FITS = 34

/** What an empty field says. Undefined: that is too long for it, and stands over the field. */
export const hintOf = ({ description = "" }: Field) => (description.length > FITS ? undefined : description)

/** The same in the form, where some have to be filled in and others not. A switch always says something. */
export function askedIn(fields: Field[]): (field: Field) => string {
  const isMixed = fields.some(({ required, type }) => required && type !== "boolean")
  const isWritten = ({ type }: Field) => type === "text" || type === "number"
  const said = (field: Field) =>
    isWritten(field) && hintOf(field) === undefined ? `${field.label}: ${field.description}` : askedOf(field)
  return (field) => `${said(field)}${isMixed && !field.required && field.type !== "boolean" ? " (optional)" : ""}`
}

/**
 * Several questions are shown one at a time, each a choice with the field for one's own words after it, which is named
 * for it. Undefined for one question, and for any other form: all of it is shown at once.
 */
export function stepsOf(fields: Field[]): Field[][] | undefined {
  const steps: Field[][] = []
  for (const field of fields) {
    const asks = steps.at(-1)?.[0]
    if ("choices" in field) steps.push([field])
    else if (field.type === "text" && asks && field.name.startsWith(asks.name)) steps.at(-1)!.push(field)
    else return undefined
  }
  return steps.length > 1 ? steps : undefined
}

/** Whether something of a step is filled in. */
export const isFilled = (step: Field[], values: Values): boolean =>
  step.some(({ name }) => values[name] !== undefined && !isEmpty(values[name]))

/**
 * A question of a step has a short name, for its tab, and its words. Claude Code gives the name as the title and the
 * words as the description, Codex the other way round.
 */
export function namedOf({ label, description = label }: Field): { name: string; words: string } {
  return description.length < label.length ? { name: description, words: label } : { name: label, words: description }
}
