import { expect, test } from "bun:test"

import { fieldsOf } from "./question-fields"
import { askedIn, contentOf, defaultsOf, hintOf, namedOf, stepsOf } from "./question-form"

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

test("several questions are steps, each with the field for one's own words; another form is not", () => {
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
  expect(stepsOf(fields.slice(0, 2))).toBeUndefined()
  expect(stepsOf([...fields, ...fieldsOf({ type: "object", properties: { name: own } })])).toBeUndefined()
})
