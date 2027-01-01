import { expect, test } from "bun:test"

import { type Field, fieldsOf } from "./question-fields"
import { answeredOf, askedIn, contentOf, defaultsOf, headOf, hintOf, namedOf, stepsOf } from "./question-form"

test("what is sent is what the form shows: defaults, a switch that is off, and what was emptied", () => {
  const fields = fieldsOf({
    type: "object",
    required: ["push", "name"],
    properties: {
      push: { type: "boolean" },
      draft: { type: "boolean", default: true },
      port: { type: "integer", default: 3000 },
      note: { type: "string", default: "None" },
      mode: { type: "string", enum: ["fast"], default: "gone" },
      name: { type: "string" },
    },
  })
  const shown = defaultsOf(fields)
  expect(contentOf(fields, shown)).toBeUndefined()
  expect(contentOf(fields, { ...shown, name: "a", port: "", note: "" })).toEqual({
    push: false,
    draft: true,
    note: "",
    name: "a",
  })
})

test("a question that is only a yes or no can be answered with no, and one with nothing filled in not at all", () => {
  const one = (type: "boolean" | "string") => fieldsOf({ type: "object", properties: { it: { type } } })
  expect(contentOf(one("boolean"), defaultsOf(one("boolean")))).toEqual({ it: false })
  expect(contentOf(one("string"), defaultsOf(one("string")))).toBeUndefined()
})

test("what an empty field has no room for on a phone stands over it, so that none of it is cut off", () => {
  const description = "Type your own answer, or add a note to the option you chose above"
  const fieldWith = (description: string) =>
    fieldsOf({ type: "object", properties: { it: { type: "string", title: "Other", description } } })
  const [long, short] = [fieldWith(description), fieldWith("A name")]
  expect([askedIn(long)(long[0]!), hintOf(long[0]!)]).toEqual([`Other: ${description}`, undefined])
  expect([askedIn(short)(short[0]!), hintOf(short[0]!)]).toEqual(["Other", "A name"])
})

test("questions are steps, each with the field for one's own words; another form is not", () => {
  const choice = (title: string, description: string) => ({ type: "string" as const, title, description, enum: ["a"] })
  const own = { type: "string" as const, title: "Other" }
  const fields = fieldsOf({
    type: "object",
    properties: {
      question_0: choice("Store", "Which database?"),
      question_0_custom: own,
      // As Codex has it.
      second: choice("Which port should it use?", "Port"),
      second_note: own,
    },
  })
  const steps = stepsOf(fields)!
  expect(steps.map((step) => step.length)).toEqual([2, 2])
  expect(steps.map(([asks]) => namedOf(asks!))).toEqual([
    { name: "Store", words: "Which database?" },
    { name: "Port", words: "Which port should it use?" },
  ])
  expect(stepsOf(fields.slice(0, 2))).toHaveLength(1)
  expect(stepsOf([...fields, ...fieldsOf({ type: "object", properties: { name: own } })])).toBeUndefined()
})

test("the title is the question, wherever the agent has it, and what an agent always says is left out", () => {
  const [claude, codex] = fieldsOf({
    type: "object",
    properties: {
      question_0: { type: "string", title: "Store", enum: ["a"] },
      second: { type: "string", title: "Which port should it use?", description: "Port", enum: ["a"] },
    },
  }) as [Field, Field]
  expect(headOf(claude, { message: "Which database?", isOnly: true })).toEqual({
    title: "Which database?",
    line: "Store",
  })
  const message = "Codex needs your input to continue."
  expect(headOf(codex, { message, isOnly: true })).toEqual({ title: "Which port should it use?", line: "Port" })
  expect(headOf(codex, { message: "For the server", isOnly: true }).line).toBe("For the server")
})

test("an answer stands under its question with one's own words, and a skipped one has none", () => {
  const fields = fieldsOf({
    type: "object",
    properties: {
      q: { type: "string", title: "Store", oneOf: [{ const: "a", title: "SQLite" }] },
      q_custom: { type: "string", title: "Other" },
    },
  })
  const message = "Which database?"
  expect(answeredOf({ message, fields, answer: { q: "a", q_custom: "in memory" } })).toEqual([
    { title: message, text: "SQLite, in memory" },
  ])
  expect(answeredOf({ message, fields, answer: null })).toEqual([{ title: message }])
})
