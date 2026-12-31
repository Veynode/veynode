import {
  Button,
  Checkbox,
  FieldLegend,
  FieldSet,
  Input,
  Label,
  RadioGroup,
  RadioGroupItem,
  Switch,
  Tabs,
  TabsList,
  TabsTrigger,
} from "@veynode/ui"
import { cn } from "cn"
import { CheckIcon } from "lucide-react"
import { useId } from "react"

import { useKept } from "../parts/kept"
import type { Field, Value, Values } from "./question-fields"
import { askedIn, askedOf, contentOf, defaultsOf, hintOf, isFilled, namedOf, stepsOf } from "./question-form"
import type { QuestionItem } from "./timeline"
import type { OnAnswer } from "./types"

/**
 * What is filled in and not sent, by question. The page goes when the person goes back or turns the phone, and what a
 * row keeps goes with it. This stays, as the words in the composer do.
 */
const unsent = new Map<string, Values>()

/** In the field for one's own words under a step: what agents say of it takes two lines. */
const OWN_WORDS = "Something else, or a note"

/** What the agent wants to know: its fields to fill in, then what was answered. */
export function QuestionCard({ item, onAnswer }: { item: QuestionItem; onAnswer: OnAnswer }) {
  const [values, setValues] = useKept(`${item.id} values`, unsent.get(item.id) ?? defaultsOf(item.fields))
  const [at, setAt] = useKept(`${item.id} step`, 0)
  if (item.answer !== undefined) return <Answered fields={item.fields} answer={item.answer} />

  const content = contentOf(item.fields, values)
  const asked = askedIn(item.fields)
  const isBegun = JSON.stringify(values) !== JSON.stringify(defaultsOf(item.fields))
  const steps = stepsOf(item.fields)
  const isLast = !steps || at >= steps.length - 1
  // Not yet all there is to see: the button leads on, and Skip and the tabs do the rest.
  const leadsOn = !isLast && !steps.every((step) => isFilled(step, values))
  const fieldOf = (field: Field, words = asked(field), onPick?: () => void, hint?: string) => (
    <QuestionField
      key={field.name}
      field={field}
      asked={words}
      value={values[field.name]}
      onPick={onPick}
      hint={hint}
      onChange={(value) =>
        setValues((before) => {
          const now = { ...before, [field.name]: value }
          unsent.set(item.id, now)
          return now
        })
      }
    />
  )
  return (
    <form
      data-slot="question"
      // The page does not load itself again over answers that are begun.
      data-unfinished={isBegun ? "" : undefined}
      className="wrap-anywhere"
      onSubmit={(event) => {
        event.preventDefault()
        if (leadsOn) setAt(at + 1)
        else if (content) onAnswer(item.id, { kind: "form", content })
      }}
    >
      <div className="flex items-center gap-2 text-sm font-semibold">
        <span data-state-dot="waiting" className="shrink-0" />
        <span className="min-w-0">{item.message}</span>
      </div>
      {steps ? (
        <>
          <Tabs value={at} onValueChange={(value) => setAt(Number(value))}>
            <TabsList className="w-full">
              {steps.map((step, i) => (
                <TabsTrigger key={step[0]!.name} value={i} className="min-w-0">
                  {isFilled(step, values) && <CheckIcon aria-label="Answered" />}
                  <span className="truncate">{namedOf(step[0]!).name}</span>
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
          {/* All lie in one place, so the card is as high as the highest and stays so from one to the next. */}
          <div data-slot="question-steps">
            {steps.map(([asks, ...own], i) => (
              <div key={asks!.name} role="tabpanel" aria-label={namedOf(asks!).name} inert={i !== at}>
                {fieldOf(
                  asks!,
                  namedOf(asks!).words,
                  asks!.type === "choice" && i < steps.length - 1 ? () => setAt(i + 1) : undefined,
                )}
                {own.map((field) => fieldOf(field, OWN_WORDS, undefined, OWN_WORDS))}
              </div>
            ))}
          </div>
        </>
      ) : (
        item.fields.map((field) => fieldOf(field))
      )}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={() => onAnswer(item.id, { kind: "decline" })}>
          Skip
        </Button>
        <Button type="submit" disabled={!leadsOn && !content}>
          {leadsOn ? "Next" : "Answer"}
        </Button>
      </div>
    </form>
  )
}

function QuestionField({
  field,
  asked,
  value,
  onChange,
  onPick,
  hint,
}: {
  field: Field
  asked: string
  value: Value | undefined
  onChange: (value: Value) => void
  /** One choice was pressed, not reached with the arrow keys. */
  onPick?: (() => void) | undefined
  /** Said in the empty field, in place of the words over it. */
  hint?: string | undefined
}) {
  const id = useId()
  if (field.type === "choice" || field.type === "choices") {
    const chosen = Array.isArray(value) ? value : value === undefined ? [] : [String(value)]
    const choices = field.choices.map((choice) => (
      <Label
        key={choice.value}
        data-slot="question-choice"
        // A key makes a click of no count, and so does the label for its control.
        onClick={(event) => event.detail > 0 && onPick?.()}
      >
        {field.type === "choice" ? (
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
          {choice.description && <span className="block text-sm text-muted-foreground">{choice.description}</span>}
        </span>
      </Label>
    ))
    return (
      <FieldSet className="min-w-0 gap-1.5">
        <FieldLegend id={id} variant="label" className="mb-1.5 font-normal">
          {asked}
        </FieldLegend>
        {field.type === "choice" ? (
          <RadioGroup
            aria-labelledby={id}
            aria-required={field.required}
            className="gap-0"
            value={chosen[0] ?? null}
            onValueChange={(choice) => onChange(String(choice))}
          >
            <div data-slot="question-choices">{choices}</div>
          </RadioGroup>
        ) : (
          <div data-slot="question-choices">{choices}</div>
        )}
      </FieldSet>
    )
  }
  const toggles = field.type === "boolean"
  return (
    <div data-keyboard-field="" className={cn("flex gap-1.5", toggles ? "items-center justify-between" : "flex-col")}>
      {hint === undefined && (
        <Label htmlFor={id} className="text-sm font-normal text-muted-foreground">
          {asked}
        </Label>
      )}
      {toggles ? (
        <Switch id={id} checked={value === true} onCheckedChange={onChange} />
      ) : (
        <Input
          id={id}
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
          placeholder={hint ?? hintOf(field)}
          aria-label={hint}
          value={typeof value === "string" || typeof value === "number" ? value : ""}
          onChange={({ target }) =>
            onChange(field.type === "number" && target.value ? Number(target.value) : target.value)
          }
        />
      )}
    </div>
  )
}

export function Answered({ fields, answer }: { fields: Field[]; answer: Values | null }) {
  const lines = answeredOf(fields, answer)
  return (
    <dl data-slot="question" data-answered="" className="wrap-anywhere">
      {lines.map(({ field, text }) => (
        <div key={field.name}>
          <dt className="text-sm text-muted-foreground">{askedOf(field)}</dt>
          <dd className="text-sm">{text}</dd>
        </div>
      ))}
      {!lines[0] && <dt className="text-sm text-muted-foreground">Question skipped</dt>}
    </dl>
  )
}

export const answeredOf = (fields: Field[], answer: Values | null) =>
  fields.flatMap((field) => {
    const value = answer?.[field.name]
    return value === undefined ? [] : [{ field, text: wordsOf(field, value) }]
  })

function wordsOf(field: Field, value: Value): string {
  const label = (v: string) => ("choices" in field && field.choices.find((c) => c.value === v)?.label) || v
  if (typeof value === "boolean") return value ? "Yes" : "No"
  return Array.isArray(value) ? value.map(label).join(", ") : label(String(value))
}
