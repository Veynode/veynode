import {
  AgentComposer,
  AgentTranscript,
  BackgroundShelf,
  ChatRoom,
  type DrawPicture,
  type Leaving,
  wordsThatShine,
} from "@veynode/chat"
import { emptyTimeline, withComing } from "@veynode/chat/log"
import { useMode, usePage } from "@veynode/navigation/react"
import type { Agent, PromptContent, Setup } from "@veynode/protocol"
import { readSelection } from "@veynode/protocol"
import { type ComponentProps, useCallback, useMemo } from "react"

import { blocksOf } from "../../data/coming"
import type { Place } from "../../data/nodes"
import { NEW_CHAT } from "../../data/unsent"
import { AgentIcon } from "../../shell/AgentIcon"
import { useComputerLook } from "../../shell/ComputerIcon"
import { ConnectionLine } from "../../shell/ConnectionLine"
import { TitleBar } from "../../shell/Page"
import { newsOf } from "../../shell/reach"
import { useTallTop } from "../../shell/use-tall-top"
import { computerInWords } from "../agents/folder-name"
import { NamedPicture } from "../bench/chat/NamedPicture"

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
 * takes its place without a move. What is changed there in the title, the talk or around the composer is to be the same here.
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
  const { backTo, goBack } = usePage()
  const phone = useMode() === "stack"
  const top = useTallTop()
  const floats = phone && top.isTall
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
  const drawPicture = useCallback<DrawPicture>(
    (named, room) => <NamedPicture {...room} chat={NEW_CHAT} named={named} />,
    [],
  )
  return (
    <div
      data-slot="starting-chat"
      // On a wide screen what was on the page before still leaves behind it, on the same ground.
      className={`${phone ? "bg-background " : ""}flex h-full min-h-0 min-w-0 flex-1 flex-col [--title-inset:calc(var(--title-bar)+var(--stack-inset-top,0px))]`}
      data-settings={floats ? "title" : undefined}
    >
      <div className="absolute inset-x-0 top-0 z-10">
        <TitleBar
          ref={top.ref}
          over
          title={first ? titleOf(first.prompt) : ""}
          icon={<AgentIcon agent={agent.id} size={floats ? 20 : 16} />}
          floats={floats}
          onBack={backTo && goBack}
          onTitle={nothing}
        >
          {/* The room of its buttons, which are there once it is a chat. */}
          <div className={phone ? "w-11" : "w-[76px]"} />
        </TitleBar>
      </div>
      <ChatRoom
        leaving={leaving}
        composer={
          <div className="pointer-events-none! *:pointer-events-auto">
            <BackgroundShelf
              tasks={undefined}
              endedTasks={undefined}
              works={first !== undefined && !setup}
              agentIcon={<AgentIcon agent={agent.id} />}
              onStop={notYet}
              onWorkflow={nothing}
              instead={{ isShown: newsOf(place) !== undefined, line: <ConnectionLine place={place} sends /> }}
            />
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
          </div>
        }
      >
        <AgentTranscript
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
          drawPicture={drawPicture}
        />
      </ChatRoom>
    </div>
  )
}

/** As the node will call it. */
function titleOf(prompt: PromptContent[]): string {
  const words = prompt.flatMap((part) => (part.type === "text" && !readSelection(part.text) ? [part.text] : []))
  const names = blocksOf(prompt).flatMap((part) => (part.type === "resource_link" ? [part.name] : []))
  return (words.join(" ") || names.join(", ")).replace(/\s+/g, " ").trim() || "New chat"
}
