import type { ReactNode } from "react"
import type { Answer, ToolKind } from "@veynode/protocol"
import { CodeBlock, Confirmation, ConfirmationAction, ConfirmationActions, ConfirmationTitle } from "@veynode/ui"

import { answersOf } from "./option-label"
import type { Ask } from "./timeline"

const questions: Partial<Record<ToolKind, string>> = {
  execute: "Run this command?",
  edit: "Make this change?",
  delete: "Delete this?",
  move: "Move this?",
  fetch: "Open this address?",
  switch_mode: "Go ahead with this plan?",
}

/** What the agent may not do unasked: the question, the command if it is one, and every answer the agent offers. */
export function PermissionCard({
  ask,
  kind,
  command,
  note,
  onAnswer,
  children,
}: {
  ask: Ask
  kind: ToolKind
  /** The command it asks to run. */
  command?: string | undefined
  /** What the agent says the command is for. */
  note?: string | undefined
  /** What it is about, under the question. Given the answers where it shows them a second time. */
  children?: ReactNode | ((answers: ReactNode) => ReactNode)
  onAnswer: (answer: Answer) => void
}) {
  const { shown, apart, isPair } = answersOf(ask.options, command)
  const actions = (
    <ConfirmationActions data-answers={isPair && apart === 0 ? "pair" : "list"}>
      {shown.map(({ option, label, isMain }, i) => (
        <ConfirmationAction
          key={option.optionId}
          data-wide
          data-main={isMain ? "" : undefined}
          data-apart={i < apart ? "" : undefined}
          variant={isMain ? "default" : "outline"}
          className="h-auto max-md:[--control:44px] py-1.5 wrap-anywhere whitespace-normal"
          title={option.name}
          onClick={() => onAnswer({ kind: "option", optionId: option.optionId })}
        >
          {label}
        </ConfirmationAction>
      ))}
    </ConfirmationActions>
  )
  return (
    <Confirmation approval={{ id: ask.requestId }} state="approval-requested" className="w-full">
      <div className="flex items-center gap-2">
        <span data-state-dot="waiting" className="shrink-0" />
        <ConfirmationTitle className="font-semibold text-foreground">
          {questions[kind] ?? "Allow this?"}
        </ConfirmationTitle>
      </div>
      {note && <p className="w-full text-sm wrap-anywhere text-muted-foreground">{note}</p>}
      {typeof children === "function" ? children(actions) : children}
      {command && <CodeBlock code={command} language="sh" label="Command" className="w-full" />}
      {actions}
    </Confirmation>
  )
}
