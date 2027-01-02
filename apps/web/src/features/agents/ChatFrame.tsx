import { useMode, usePage } from "@veynode/navigation/react"
import type { MouseEventHandler, ReactNode, Ref } from "react"

import { TitleBar } from "../../shell/Page"
import { useTallTop } from "../../shell/use-tall-top"

type ChatFrameProps = {
  ref?: Ref<HTMLDivElement>
  title: string
  icon: (size: number) => ReactNode
  onTitle: () => void
  /** In place of the title while it is changed. */
  field?: ReactNode
  /** At the end of the title's line. */
  buttons: ReactNode
  /** It has an agent, and its talk goes on under the title. */
  hasTalk?: boolean
  /** What is behind it is still to be seen while that leaves. */
  isClear?: boolean
  onClick?: MouseEventHandler
  /** `floats`: nothing is under the composer, which has all in it. */
  children: (floats: boolean) => ReactNode
}

/** The page of a chat around its talk: of one that is there, and of one whose first message is on its way. */
export function ChatFrame(props: ChatFrameProps) {
  const { ref, title, icon, onTitle, field, buttons, hasTalk = true, isClear = false, onClick, children } = props
  const { backTo, goBack } = usePage()
  const phone = useMode() === "stack"
  const top = useTallTop()
  // On a phone whose screen goes on behind an island and the home indicator, whole bars would take much of it: the title,
  // its buttons and the composer float over the talk, and nothing is under the composer.
  const floats = phone && hasTalk && top.isTall
  return (
    <div
      ref={ref}
      className={`${isClear ? "" : "bg-background "}flex h-full min-h-0 min-w-0 flex-1 flex-col [--title-inset:calc(var(--title-bar)+var(--stack-inset-top,0px))]`}
      data-settings={floats ? "title" : undefined}
      onClick={onClick}
    >
      {/* Over a talk it has no room of its own: that goes on under it. */}
      <div className={hasTalk ? "absolute inset-x-0 top-0 z-10" : "flex-none"}>
        <TitleBar
          ref={top.ref}
          over={hasTalk}
          title={title}
          icon={icon(floats ? 20 : 16)}
          floats={floats}
          onBack={backTo && goBack}
          onTitle={onTitle}
          field={field}
        >
          {buttons}
        </TitleBar>
      </div>
      {children(floats)}
    </div>
  )
}
