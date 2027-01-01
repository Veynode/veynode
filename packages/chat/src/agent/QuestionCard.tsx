import { Button, Checkbox, Input, Label, RadioGroup, RadioGroupItem, Sticker, Switch } from "@veynode/ui"
import { CheckIcon, ChevronLeftIcon, XIcon } from "lucide-react"
import { type ReactNode, useId } from "react"

import { CardLine } from "../parts/CardLine"
import { FormHead } from "../parts/FormHead"
import { useKept } from "../parts/kept"
import type { Field, Value, Values } from "./question-fields"
import { answeredOf, askedIn, contentOf, defaultsOf, headOf, hintOf, isFilled, stepsOf } from "./question-form"
import type { QuestionItem } from "./timeline"
import type { OnAnswer } from "./types"

/**
 * What is filled in and not sent, by question. The page goes when the person goes back or turns the phone, and what a
 * row keeps goes with it. This stays, as the words in the composer do.
 */
const unsent = new Map<string, Values>()

/** In the field for one's own words under a question: what agents say of it takes two lines. */
const OWN_WORDS = "Something else, or a note"

/** What the agent wants to know: its questions one at a time, or its form, then what was answered. */
export function QuestionCard({ item, onAnswer }: { item: QuestionItem; onAnswer: OnAnswer }) {
  const [values, setValues] = useKept(`${item.id} values`, unsent.get(item.id) ?? defaultsOf(item.fields))
  const [at, setAt] = useKept(`${item.id} step`, 0)
  if (item.answer !== undefined) return <Answered item={item} />

  const content = contentOf(item.fields, values)
  const isBegun = JSON.stringify(values) !== JSON.stringify(defaultsOf(item.fields))
  const steps = stepsOf(item.fields)
  const last = (steps?.length ?? 1) - 1
  // At the end of them, to one that has to be answered and is not.
  const left = content
    ? -1
    : (steps?.findIndex((step) => step.some((one) => one.required && !isFilled([one], values))) ?? -1)
  const next = at < last ? at + 1 : left === at ? -1 : left
  const fieldOf = (field: Field): FieldProps => ({
    field,
    value: values[field.name],
    onChange: (value) =>
      setValues((before) => {
        const now = { ...before, [field.name]: value }
        unsent.set(item.id, now)
        return now
      }),
  })
  const questions = steps?.map(([asks, ...own], i) => (
    <Question
      key={asks!.name}
      {...headOf(asks!, { message: item.message, isOnly: last === 0 })}
      asks={fieldOf(asks!)}
      own={own.map(fieldOf)}
      hidden={i !== at}
      onPick={i < last ? () => setAt(i + 1) : undefined}
    />
  ))
  return (
    <form
      data-slot="question"
      // The page does not load itself again over answers that are begun.
      data-unfinished={isBegun ? "" : undefined}
      onSubmit={(event) => {
        event.preventDefault()
        if (next >= 0) setAt(next)
        else if (content) onAnswer(item.id, { kind: "form", content })
      }}
    >
      {!questions ? (
        <Form message={item.message} fields={item.fields} fieldOf={fieldOf} />
      ) : last > 0 ? (
        // All lie in one place, so the card is as high as the highest and stays so from one to the next.
        <div data-slot="question-steps">{questions}</div>
      ) : (
        questions
      )}
      <CardLine
        ways={
          <>
            <Button type="button" variant="ghost" size="sm" onClick={() => onAnswer(item.id, { kind: "decline" })}>
              Skip
            </Button>
            <Button type="submit" size="sm" disabled={next < 0 && !content}>
              {next >= 0 ? "Next" : "Answer"}
            </Button>
          </>
        }
      >
        {last > 0 && (
          <>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="-ml-2"
              aria-label="Back"
              disabled={at === 0}
              onClick={() => setAt(at - 1)}
            >
              <ChevronLeftIcon />
            </Button>
            <span className="tabular-nums">
              {at + 1} of {last + 1}
            </span>
          </>
        )}
      </CardLine>
    </form>
  )
}

type FieldProps = { field: Field; value: Value | undefined; onChange: (value: Value) => void }

type QuestionProps = {
  title: string
  line: string | undefined
  asks: FieldProps
  /** For one's own words. */
  own: FieldProps[]
  hidden: boolean
  /** One choice was pressed, not reached with the arrow keys. */
  onPick: (() => void) | undefined
}

function Question({ title, line, asks, own, hidden, onPick }: QuestionProps) {
  const id = useId()
  return (
    <div role="group" aria-labelledby={id} inert={hidden}>
      <FormHead id={id} sticker="question" title={title} line={line} />
      <div data-slot="ask-box">
        <Choices {...asks} labelledBy={id} onPick={onPick} />
        {own.map((one) => (
          <Written key={one.field.name} {...one} hint={OWN_WORDS} aria-label={OWN_WORDS} />
        ))}
      </div>
    </div>
  )
}

/** Any other form: all of it at once, the fields between two choices in one box. */
function Form({
  message,
  fields,
  fieldOf,
}: {
  message: string
  fields: Field[]
  fieldOf: (field: Field) => FieldProps
}) {
  const id = useId()
  const asked = askedIn(fields)
  const parts: ReactNode[] = []
  let rows: ReactNode[] = []
  const close = () => {
    if (rows[0])
      parts.push(
        <div key={parts.length} data-slot="ask-box">
          {rows}
        </div>,
      )
    rows = []
  }
  for (const field of fields) {
    const its = `${id} ${field.name}`
    if ("choices" in field) {
      close()
      parts.push(
        <fieldset key={field.name} data-slot="question-set">
          <legend id={its}>{asked(field)}</legend>
          <div data-slot="ask-box">
            <Choices {...fieldOf(field)} labelledBy={its} />
          </div>
        </fieldset>,
      )
    } else {
      const { value, onChange } = fieldOf(field)
      const toggles = field.type === "boolean"
      rows.push(
        <div key={field.name} data-slot="question-field" data-keyboard-field="" data-toggles={toggles ? "" : undefined}>
          <Label htmlFor={its}>{asked(field)}</Label>
          {toggles ? (
            <Switch id={its} checked={value === true} onCheckedChange={onChange} />
          ) : (
            <Written id={its} {...fieldOf(field)} hint={hintOf(field)} />
          )}
        </div>,
      )
    }
  }
  close()
  return (
    <>
      <FormHead sticker="question" title={message} />
      {parts}
    </>
  )
}

type ChoicesProps = FieldProps & { labelledBy: string; onPick?: (() => void) | undefined }

function Choices({ field, value, onChange, labelledBy, onPick }: ChoicesProps) {
  if (!("choices" in field)) return null
  const isOne = field.type === "choice"
  const chosen = Array.isArray(value) ? value : value === undefined ? [] : [String(value)]
  const choices = field.choices.map((choice) => (
    <Label
      key={choice.value}
      data-slot="question-choice"
      // A key makes a click of no count, and so does the label for its control.
      onClick={(event) => event.detail > 0 && onPick?.()}
    >
      {isOne ? (
        <RadioGroupItem value={choice.value} />
      ) : (
        <Checkbox
          checked={chosen.includes(choice.value)}
          onCheckedChange={(checked) =>
            onChange(checked ? [...chosen, choice.value] : chosen.filter((c) => c !== choice.value))
          }
        />
      )}
      <span className="min-w-0">
        <span className="block font-medium">{choice.label}</span>
        {choice.description && <span className="block text-muted-foreground">{choice.description}</span>}
      </span>
    </Label>
  ))
  return isOne ? (
    <RadioGroup
      aria-labelledby={labelledBy}
      aria-required={field.required}
      className="gap-0"
      value={chosen[0] ?? null}
      onValueChange={(choice) => onChange(String(choice))}
    >
      {choices}
    </RadioGroup>
  ) : (
    <div role="group" aria-labelledby={labelledBy}>
      {choices}
    </div>
  )
}

type WrittenProps = FieldProps & { id?: string; hint?: string | undefined; "aria-label"?: string }

/** A row of the box to write in. */
function Written({ field, value, onChange, hint, ...named }: WrittenProps) {
  return (
    <Input
      {...named}
      data-bare=""
      data-keyboard-field={named.id ? undefined : ""}
      type={field.type}
      aria-required={field.required}
      {...(field.type === "number" && {
        min: field.min,
        max: field.max,
        step: "any",
        // The browser says it as it does the others, at the field. With a step it would count from what was there.
        ref: (input: HTMLInputElement | null) =>
          input?.setCustomValidity(
            field.whole && typeof value === "number" && !Number.isInteger(value) ? "Enter a whole number" : "",
          ),
      })}
      placeholder={hint}
      value={typeof value === "string" || typeof value === "number" ? value : ""}
      onChange={({ target }) => onChange(field.type === "number" && target.value ? Number(target.value) : target.value)}
    />
  )
}

/** What is left of it: the questions and under each its answer. */
const Answered = ({ item }: { item: QuestionItem }) => (
  <div data-slot="question" data-answered="">
    <div data-slot="question-answers">
      <Sticker kind="question" size={40} />
      <dl>
        {answeredOf(item).map(({ title, text }) => (
          <div key={title}>
            <dt className="font-semibold">{title}</dt>
            <dd className="flex gap-1.5 text-muted-foreground">
              {text === undefined ? (
                <XIcon aria-hidden className="h-lh w-3.5 flex-none" />
              ) : (
                <CheckIcon aria-hidden className="h-lh w-3.5 flex-none" />
              )}
              <span className="min-w-0 flex-1">{text ?? "Skipped"}</span>
            </dd>
          </div>
        ))}
      </dl>
    </div>
  </div>
)
