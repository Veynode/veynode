import type { Session, SessionState, Setup } from "@veynode/protocol"
import { Button, atTimeOf, timeOf } from "@veynode/ui"
import { type ReactNode, useMemo, useState } from "react"

import { useChatRoom } from "../room/context"
import { AgentRow, NONE } from "./AgentRow"
import { SetupCard } from "./SetupCard"
import { saidIn } from "./timeline"

export type WaitingPromptsProps = {
  queue: SessionState["queue"]
  /** Those that are sent at a time. */
  later?: SessionState["later"]
  /** When the session goes on after its limit: until then none of them is sent. */
  goesOnAt?: SessionState["goesOnAt"]
  /** Takes all of the queue back into the composer. */
  onTakeBack?: (() => void) | undefined
  /** Sends them at once, and stops the turn for that. Without it there is no button: nothing here can stop that turn. */
  onSendNow?: (() => void) | undefined
  /** Takes back one that is sent at a time. */
  onTakeLater?: ((id: string) => void) | undefined
  /** The chat goes on at another computer after that. */
  move?: Session["move"]
  /** It stays here after all. */
  onStay?: (() => void) | undefined
  /** The project comes from another computer first, and which agent waits for it. */
  setup?: { of: Setup; agent: string } | undefined
  /** Nothing was said before: the first has its time above it, as in the talk, or it would go down for that as it begins. */
  isFirst?: boolean | undefined
}

/**
 * What the person wrote and the agent did not read yet, grey under the talk: while it works, as in Claude Code, and what
 * they want sent at a time. Once they have stopped it, it stays there until they send it.
 */
export function WaitingPrompts({
  queue,
  later = [],
  goesOnAt,
  onTakeBack,
  onSendNow,
  onTakeLater,
  move,
  onStay,
  setup,
  isFirst = false,
}: WaitingPromptsProps) {
  const stays = queue.some((prompt) => prompt.stays)
  // Of a chat that goes elsewhere what waits is for the agent here.
  const waitsFor = setup?.of.to === undefined ? setup?.of.project : undefined
  // The card says it, but not that the other computer cannot be asked.
  const saysMove = move && (!setup || (move.why !== undefined && !move.failed))
  return (
    <>
      {queue.length > 0 && (
        <Waiting
          prompts={queue}
          isFirst={isFirst}
          label={waitsFor ? `Starts when ${waitsFor} is ready` : stays ? "Not sent yet" : "Not read by the agent yet"}
        >
          {stays && <span className="self-center px-2 text-xs text-muted-foreground">Not sent yet</span>}
          {waitsFor && (
            <span className="self-center px-2 text-xs text-muted-foreground">Starts when {waitsFor} is ready</span>
          )}
          <Edit onEdit={onTakeBack}>
            Edit <kbd>↑</kbd>
          </Edit>
          {onSendNow && !waitsFor && (
            <Button variant="ghost" size="xs" onMouseDown={(event) => event.preventDefault()} onClick={onSendNow}>
              Send now <kbd>Ctrl ↵</kbd>
            </Button>
          )}
        </Waiting>
      )}
      {later.map((prompt) => (
        <LaterPrompt key={prompt.id} prompt={prompt} goesOnAt={goesOnAt ?? 0} onEdit={() => onTakeLater?.(prompt.id)} />
      ))}
      {saysMove && <Move move={move} onStay={onStay} />}
      {setup && (
        <div data-slot="setting-up">
          <SetupCard setup={setup.of} agent={setup.agent} />
        </div>
      )}
    </>
  )
}

/** That it goes elsewhere once the agent is done, what it waits for besides, or why it did not go. */
function Move({ move, onStay }: { move: NonNullable<Session["move"]>; onStay: (() => void) | undefined }) {
  const { computer, why, failed } = move
  const words = failed ? `Could not move to ${computer}` : `Moves to ${computer} when done`
  return (
    <div data-slot="waiting-prompts" role="status" className="flex items-center justify-end">
      <p className="min-w-0 px-2 py-1 text-right text-xs text-muted-foreground">
        {words}
        {why && <span className="block">{why}</span>}
      </p>
      <Button variant="ghost" size="xs" onMouseDown={(event) => event.preventDefault()} onClick={onStay}>
        {failed ? "OK" : "Cancel"}
      </Button>
    </div>
  )
}

function LaterPrompt({
  prompt,
  goesOnAt,
  onEdit,
}: {
  prompt: SessionState["queue"][number] & { at: number }
  goesOnAt: number
  onEdit: () => void
}) {
  const when = prompt.at < goesOnAt ? `when the limit resets, ${atTimeOf(goesOnAt)}` : atTimeOf(prompt.at)
  return (
    <Waiting prompts={useMemo(() => [prompt], [prompt])} label={`To be sent ${when}`}>
      <span className="self-center px-2 text-xs text-muted-foreground">To be sent {when}</span>
      <Edit onEdit={onEdit}>Edit</Edit>
    </Waiting>
  )
}

/** `children`: what is under them. */
function Waiting({
  prompts,
  label,
  isFirst = false,
  children,
}: {
  prompts: SessionState["queue"]
  label: string
  isFirst?: boolean
  children: ReactNode
}) {
  const [now] = useState(() => timeOf(Date.now()))
  const items = useMemo(
    () => prompts.map(({ id, content }) => ({ id, seq: 0, at: 0, kind: "prompt" as const, ...saidIn(content) })),
    [prompts],
  )
  return (
    <div data-slot="waiting-prompts" data-first={isFirst || undefined}>
      <ul aria-label={label} className="flex flex-col gap-1">
        {items.map((item, i) => (
          // As in the talk: the corners where two bubbles meet.
          <li
            key={item.id}
            data-row={item.id}
            data-joins={[i > 0 && "above", i < items.length - 1 && "below"].filter(Boolean).join(" ")}
          >
            <AgentRow
              item={item}
              time={isFirst && i === 0 ? now : undefined}
              unsent
              nested={NONE}
              live={false}
              running={false}
              cwd=""
              onAnswer={nobody}
            />
          </li>
        ))}
      </ul>
      <div data-slot="waiting-actions" className="flex justify-end">
        {children}
      </div>
    </div>
  )
}

function Edit({ onEdit, children }: { onEdit: (() => void) | undefined; children: ReactNode }) {
  const room = useChatRoom()
  return (
    <Button
      variant="ghost"
      size="xs"
      // Whoever is writing goes on.
      onMouseDown={(event) => event.preventDefault()}
      onClick={() => {
        // In the press itself, or a phone does not bring its keyboard.
        room?.editor.current?.focus()
        onEdit?.()
      }}
    >
      {children}
    </Button>
  )
}

const nobody = () => {}
