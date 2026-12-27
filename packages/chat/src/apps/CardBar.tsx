import { Button } from "@veynode/ui"
import { ArrowUpRightIcon, XIcon } from "lucide-react"
import type { ReactNode } from "react"

export type CardBarProps = {
  /** 20px. */
  icon: ReactNode
  title: string
  detail?: string | undefined
  problem?: string | undefined
  onStop?: (() => void) | undefined
  onOpen?: (() => void) | undefined
  onClose?: (() => void) | undefined
}

/** The line of ours over what runs in the conversation itself: what it is, and the ways on. */
export const CardBar = ({ icon, title, detail, problem, onStop, onOpen, onClose }: CardBarProps) => (
  <div data-slot="app-bar">
    {icon}
    <span className="min-w-0 flex-1 truncate">
      <span className="font-medium">{title}</span>
      {detail !== undefined && <span className="text-muted-foreground"> · {detail}</span>}
      {problem !== undefined && <span className="text-(--waiting)"> · {problem}</span>}
    </span>
    {onStop && (
      <Button
        variant="ghost"
        size="sm"
        className="text-muted-foreground"
        aria-label={`Stop using ${title}`}
        onClick={onStop}
      >
        Stop
      </Button>
    )}
    <Button
      variant="ghost"
      size="icon-sm"
      className="text-muted-foreground"
      aria-label={`Open ${title} beside the chat`}
      onClick={onOpen}
    >
      <ArrowUpRightIcon />
    </Button>
    <Button
      variant="ghost"
      size="icon-sm"
      className="text-muted-foreground"
      aria-label={`Close ${title}`}
      onClick={onClose}
    >
      <XIcon />
    </Button>
  </div>
)
