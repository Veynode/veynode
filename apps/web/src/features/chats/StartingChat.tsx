import { AgentComposer, AgentTranscript, ChatRoom, type Leaving, wordsThatShine } from "@veynode/chat"
import { emptyTimeline, withComing } from "@veynode/chat/log"
import { useMode } from "@veynode/navigation/react"
import type { Agent, PromptContent, Setup } from "@veynode/protocol"
import { readSelection } from "@veynode/protocol"
import { type ComponentProps, useMemo } from "react"

import { blocksOf } from "../../data/coming"
import type { Place } from "../../data/nodes"
import { readingPlace } from "../../data/reading"
import { NEW_CHAT } from "../../data/unsent"
import { AgentIcon } from "../../shell/AgentIcon"
import { useComputerLook } from "../../shell/ComputerIcon"
import { ConnectionLine } from "../../shell/ConnectionLine"
import { newsOf } from "../../shell/reach"
import { ChatFrame } from "../agents/ChatFrame"
import { computerInWords } from "../agents/folder-name"
import { ChatFoot } from "../bench/chat/ChatFoot"
import { useSentParts } from "../bench/chat/use-row-parts"

/** The first message, before the computer has it. Its id is the one it has in the log. */
export type First = { id: string; at: number; prompt: PromptContent[] }

type StartingChatProps = {
  place: Place
  agent: Agent
  cwd: string | undefined
  /** Undefined: it is still in the composer, and sent at once. */
  first: First | undefined
  /** Where it comes from, as the chat opens. */
  leaving: Leaving | undefined
  /** Its project comes from another computer first, and it waits for that. */
  setup: Setup | undefined
  /** What is written meanwhile: it goes along to the chat. */
  unsent: ComponentProps<typeof AgentComposer>["unsent"]
  state: ComponentProps<typeof AgentComposer>["state"]
  mentions: ComponentProps<typeof AgentComposer>["mentions"]
  onConfigure: ComponentProps<typeof AgentComposer>["onConfigure"]
}

const nothing = () => {}
const notYet = () => Promise.resolve()

/**
 * A chat from the press of Send until its computer has it: drawn as `SessionPage` draws it a moment later, which then
 * takes its place without a move. Both have the same frame (`ChatFrame`), foot (`ChatFoot`) and parts of a message (`useSentParts`).
 */
export function StartingChat({
  place,
  agent,
  cwd,
  first,
  leaving,
  setup,
  unsent,
  state,
  mentions,
  onConfigure,
}: StartingChatProps) {
  const phone = useMode() === "stack"
  const timeline = useMemo(
    () =>
      first && !setup
        ? withComing(emptyTimeline, [{ id: first.id, at: first.at, content: blocksOf(first.prompt) }])
        : emptyTimeline,
    [first, setup],
  )
  const setsUp = {
    computer: computerInWords(place),
    ...useComputerLook(place),
  }
  const sentParts = useSentParts(NEW_CHAT)
  return (
    <ChatFrame
      title={first ? titleOf(first.prompt) : ""}
      icon={(size) => <AgentIcon agent={agent.id} size={size} />}
      onTitle={nothing}
      // On a wide screen what was on the page before still leaves behind it, on the same ground.
      isClear={!phone}
      // The room of its buttons, which are there once it is a chat.
      buttons={<div className={phone ? "w-11" : "w-[76px]"} />}
    >
      {(floats) => (
        <ChatRoom
          leaving={leaving}
          composer={
            <ChatFoot
              shelf={{
                tasks: undefined,
                endedTasks: undefined,
                works: first !== undefined && !setup,
                agentIcon: <AgentIcon agent={agent.id} />,
                onStop: notYet,
                onWorkflow: nothing,
                instead: { isShown: newsOf(place) !== undefined, line: <ConnectionLine place={place} sends /> },
              }}
            >
              <AgentComposer
                agent={agent.name}
                state={state}
                unsent={unsent}
                running={first !== undefined && !setup}
                onSend={notYet}
                mentions={mentions}
                onConfigure={onConfigure}
                settings={floats ? "inside" : "under"}
              />
            </ChatFoot>
          }
        >
          <AgentTranscript
            {...sentParts}
            onTopmostChange={readingPlace(NEW_CHAT).onTopmostChange}
            cwd={cwd ?? ""}
            timeline={timeline}
            commands={state.commands}
            shining={wordsThatShine(state.config)}
            onAnswer={nothing}
            setsUp={setsUp}
            waiting={
              first &&
              setup && {
                queue: [{ id: first.id, content: blocksOf(first.prompt) }],
                setup: { of: setup, agent: agent.name },
              }
            }
          />
        </ChatRoom>
      )}
    </ChatFrame>
  )
}

/** As the node will call it. */
function titleOf(prompt: PromptContent[]): string {
  const words = prompt.flatMap((part) => (part.type === "text" && !readSelection(part.text) ? [part.text] : []))
  const names = blocksOf(prompt).flatMap((part) => (part.type === "resource_link" ? [part.name] : []))
  return (words.join(" ") || names.join(", ")).replace(/\s+/g, " ").trim() || "New chat"
}
