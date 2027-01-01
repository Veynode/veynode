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
const askedOf = (field: Field) => ("choices" in field ? (field.description ?? field.label) : field.label)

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
 * Questions are shown one at a time, each a choice with the field for one's own words after it, which is named for it.
 * Undefined for any other form: all of it is shown at once.
 */
export function stepsOf(fields: Field[]): Field[][] | undefined {
  const steps: Field[][] = []
  for (const field of fields) {
    const asks = steps.at(-1)?.[0]
    if ("choices" in field) steps.push([field])
    else if (field.type === "text" && asks && field.name.startsWith(asks.name)) steps.at(-1)!.push(field)
    else return undefined
  }
  return steps[0] && steps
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

/** What Codex and Claude say over questions that say all there is by themselves. */
const SAYS_NOTHING = /^(Codex needs your input to continue|Please answer the following questions)\.$/

/** A question's own words as the title, and under it what else there is to know: the agent's message, or its name. */
export function headOf(asks: Field, { message, isOnly }: { message: string; isOnly: boolean }) {
  const { name, words } = namedOf(asks)
  const isSaid = !SAYS_NOTHING.test(message)
  // Claude has the words of a single question in the message, and only its name here.
  const [title, line] =
    isOnly && isSaid && asks.description === undefined ? [message, name] : [words, isSaid ? message : name]
  return { title, line: line === title ? undefined : line }
}

type Asked = { message: string; fields: Field[]; answer?: Values | null | undefined }

/** What is left of it: each question with its answer. Without a text for one that was skipped. */
export function answeredOf({ message, fields, answer }: Asked): { title: string; text?: string }[] {
  const steps = stepsOf(fields)
  const asked = steps
    ? steps.map((step) => ({ title: headOf(step[0]!, { message, isOnly: steps.length === 1 }).title, step }))
    : fields.map((field) => ({ title: askedOf(field), step: [field] }))
  const answered = asked.flatMap(({ title, step }) => {
    const said = step.flatMap((field) => {
      const value = answer?.[field.name]
      return value === undefined ? [] : [wordsOf(field, value)]
    })
    return said[0] === undefined ? [] : [{ title, text: said.filter(Boolean).join(", ") || "Left empty" }]
  })
  if (answered[0]) return answered
  const isSaid = !SAYS_NOTHING.test(message)
  return [{ title: asked.length === 1 ? asked[0]!.title : isSaid ? message : `${asked.length} questions` }]
}

function wordsOf(field: Field, value: Value): string {
  const label = (v: string) => ("choices" in field && field.choices.find((c) => c.value === v)?.label) || v
  if (typeof value === "boolean") return value ? "Yes" : "No"
  return Array.isArray(value) ? value.map(label).join(", ") : label(String(value))
}
