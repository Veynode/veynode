import type { FileContent } from "@veynode/protocol"
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  IconSwap,
  Spinner,
  toast,
  useCopy,
} from "@veynode/ui"
import { CopyIcon, EllipsisIcon, SearchIcon } from "lucide-react"
import type { ReactNode } from "react"

import { useWaysToOpen } from "./OpenWith"
import { useSaveFile } from "./SaveFile"

/** As it is on that computer. */
export type FileThere = { sessionId: string; path: string; file: FileContent }

type FileMenuProps = {
  text: string
  /** Undefined: it is not there, or not as it is seen here. */
  there: FileThere | undefined
  onFind: () => void
}

/** What a text is not often opened for. */
export function FileMenu({ text, there, onFind }: FileMenuProps) {
  return there ? (
    <WithFile {...{ text, there, onFind }} />
  ) : (
    <Menu isBusy={false}>
      <OfText {...{ text, onFind }} />
    </Menu>
  )
}

function WithFile({ text, there, onFind }: FileMenuProps & { there: FileThere }) {
  const { ways, isOpening } = useWaysToOpen(there)
  const saving = useSaveFile(there)
  return (
    <Menu isBusy={isOpening || saving?.isComing === true}>
      <OfText {...{ text, onFind }} />
      {saving && (
        <DropdownMenuItem disabled={saving.isComing} onClick={saving.save}>
          {/* What was written is saved by another button. */}
          {saving.icon} {saving.shares ? "Share" : "Download"} {saving.isComing && saving.done}
        </DropdownMenuItem>
      )}
      {ways.length > 0 && <DropdownMenuSeparator />}
      {ways.map(({ id, name, icon, open }) => (
        <DropdownMenuItem key={id} disabled={isOpening} onClick={open}>
          {icon} <span className="truncate">Open in {name}</span>
        </DropdownMenuItem>
      ))}
    </Menu>
  )
}

function OfText({ text, onFind }: Pick<FileMenuProps, "text" | "onFind">) {
  const [, copy] = useCopy()
  if (text === "") return null
  return (
    <>
      <DropdownMenuItem onClick={onFind}>
        <SearchIcon /> Find in file
      </DropdownMenuItem>
      <DropdownMenuItem onClick={() => void copy(text).then((isDone) => isDone && toast.done("Copied"))}>
        <CopyIcon /> Copy all
      </DropdownMenuItem>
    </>
  )
}

const Menu = ({ isBusy, children }: { isBusy: boolean; children: ReactNode }) => (
  <DropdownMenu>
    <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label="More" title="More" />}>
      <IconSwap shown={isBusy ? "busy" : "rest"} icons={{ rest: <EllipsisIcon />, busy: <Spinner /> }} />
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" className="w-56">
      {children}
    </DropdownMenuContent>
  </DropdownMenu>
)
