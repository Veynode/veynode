import type { SessionState } from "@veynode/protocol"
import type { ReactNode } from "react"

import { MoreWordsContext } from "./AgentRow"
import { RETRYING } from "./failures"
import {
  type AskFirst,
  AskFirstContext,
  ChangeModelContext,
  ChatContext,
  type DrawComputer,
  DrawComputerContext,
  type GoOn,
  GoOnContext,
  type OnRetry,
  type OnSignIn,
  RetryContext,
  SignInContext,
} from "./NoticeLine"
import {
  OpenMediaContext,
  type DrawLinkedPicture,
  DrawLinkedPictureContext,
  type DrawPoster,
  DrawPosterContext,
  type DrawVideo,
  DrawVideoContext,
  type DrawPicture,
  DrawPictureContext,
} from "./pictures"
import { type SetsUp, SetsUpContext } from "./SetupCard"
import { type SentActions, SentActionsContext } from "./SentEnd"
import { OpenShownContext } from "./ShownCard"
import { ThinkingContext, thinkingWord } from "./thinking"
import type { ShownItem, TextItem, Timeline } from "./timeline"
import type { OnAnswer } from "./types"
import { type ReadWhole, WholeContext } from "./whole"

/** What the page gives for the rows of a session, in the talk and in a dialog over it. */
export type RowParts = {
  /** The session's folder: paths in it are shown from there. */
  cwd: string
  /** The agent does not get through to its model, and tries again. */
  retrying?: SessionState["retrying"]
  /** Asks once more for what a turn that failed did not get done. Without it nobody can. */
  onRetry?: OnRetry | undefined
  /** Leads to where the person signs in to the agent. */
  onSignIn?: OnSignIn | undefined
  /** What can be done with a message of the person's, besides copying it. Keep it the same as long as that is. */
  sent?: SentActions | undefined
  /** Goes to another chat. Keep it the same function. */
  onChat?: ((id: string) => void) | undefined
  /** Draws the icon of the computer a chat went to or came from. Keep it the same function. */
  drawComputer?: DrawComputer | undefined
  /** Opens what chooses the model. Without it there is none to choose. */
  onChangeModel?: (() => void) | undefined
  /** Without it the agent asks already, or cannot. Keep it the same as long as that is. */
  askFirst?: AskFirst | undefined
  /** For a project that comes from another computer. Keep it the same as long as that is. */
  setsUp?: SetsUp | undefined
  /** Without it the session cannot go on by itself after a limit. */
  goOn?: GoOn | undefined
  /** Keep it the same function: every item gets it. */
  onAnswer: OnAnswer
  /** A picture was pressed, by its id in `picturesOf`. Keep it the same function, too. */
  onPicture?: ((id: string) => void) | undefined
  /**
   * Reads the long texts of a call that has ended, when the person opens it (see `ToolItem.more` and `wholeOf`). Keep it
   * the same function.
   */
  readWhole?: ReadWhole | undefined
  /** A video or a sound that was sent was pressed, by its path. Without it they are only named. Keep it the same function. */
  onMedia?: ((path: string) => void) | undefined
  /** Something that the agent shows was pressed. Keep it the same function. */
  onShown?: ((shown: ShownItem) => void) | undefined
  /** Draws a picture that the node only named (see `pictures.ts` of the protocol). Keep it the same function. */
  drawPicture?: DrawPicture | undefined
  /** Draws a picture that an answer shows from the disk. Without it that is a link. Keep it the same function. */
  drawLinked?: DrawLinkedPicture | undefined
  /** Draws a picture out of a video. Without it the room for that stays empty. Keep it the same function. */
  drawPoster?: DrawPoster | undefined
  /** Plays a video where its picture is. Without it a press opens it. Keep it the same function. */
  drawVideo?: DrawVideo | undefined
}

/** For what is deep in a row. */
export function RowContexts({
  items,
  more,
  retrying,
  onRetry,
  onSignIn,
  onChangeModel,
  askFirst,
  goOn,
  readWhole,
  drawPicture,
  drawLinked,
  drawPoster,
  drawVideo,
  onMedia,
  onShown,
  sent,
  onChat,
  drawComputer,
  setsUp,
  children,
}: Pick<
  RowParts,
  | "retrying"
  | "onRetry"
  | "onSignIn"
  | "onChangeModel"
  | "askFirst"
  | "goOn"
  | "readWhole"
  | "drawPicture"
  | "drawLinked"
  | "drawPoster"
  | "drawVideo"
  | "onMedia"
  | "onShown"
  | "sent"
  | "onChat"
  | "drawComputer"
  | "setsUp"
> & {
  items: Timeline["items"]
  more?: TextItem | undefined
  children: ReactNode
}) {
  const prompt = items.findLast(({ kind }) => kind === "prompt")
  const word = retrying ? RETRYING[retrying] : thinkingWord(prompt?.id ?? "")
  return (
    <ThinkingContext value={word}>
      <RetryContext value={onRetry ?? null}>
        <SignInContext value={onSignIn ?? null}>
          <ChangeModelContext value={onChangeModel ?? null}>
            <GoOnContext value={goOn ?? null}>
              <WholeContext value={readWhole ?? null}>
                <DrawPictureContext value={drawPicture ?? null}>
                  <DrawLinkedPictureContext value={drawLinked ?? null}>
                    <DrawPosterContext value={drawPoster ?? null}>
                      <DrawVideoContext value={drawVideo ?? null}>
                        <OpenMediaContext value={onMedia ?? null}>
                          <OpenShownContext value={onShown ?? null}>
                            <SentActionsContext value={sent ?? null}>
                              <ChatContext value={onChat ?? null}>
                                <DrawComputerContext value={drawComputer ?? null}>
                                  <AskFirstContext value={askFirst ?? null}>
                                    <MoreWordsContext value={more}>
                                      {setsUp ? <SetsUpContext value={setsUp}>{children}</SetsUpContext> : children}
                                    </MoreWordsContext>
                                  </AskFirstContext>
                                </DrawComputerContext>
                              </ChatContext>
                            </SentActionsContext>
                          </OpenShownContext>
                        </OpenMediaContext>
                      </DrawVideoContext>
                    </DrawPosterContext>
                  </DrawLinkedPictureContext>
                </DrawPictureContext>
              </WholeContext>
            </GoOnContext>
          </ChangeModelContext>
        </SignInContext>
      </RetryContext>
    </ThinkingContext>
  )
}
