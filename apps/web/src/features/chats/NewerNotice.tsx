import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useMode, usePage } from "@veynode/navigation/react"
import {
  Action,
  Actions,
  Button,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  Notice,
  Spinner,
  Sticker,
} from "@veynode/ui"
import { ChevronDownIcon, ChevronRightIcon, FolderOpenIcon, FolderPlusIcon } from "lucide-react"
import { useEffect, useRef, useState } from "react"

import { useAnySession, useNodes } from "../../data/node"
import { type Place, placeKey } from "../../data/nodes"
import { ComputerIcon } from "../../shell/ComputerIcon"
import { FolderIcon } from "../../shell/FolderIcon"
import { tell } from "../../shell/tell"
import { computerInWords, computerName, folderName } from "../agents/folder-name"
import { FolderChoices } from "../agents/FolderPicker"
import type { Target } from "../agents/move-choices"
import { canSay, onComputersQuery } from "../agents/project-query"
import { newestFor, standingsTo } from "../agents/project-state"
import { newsIn } from "../agents/project-words"
import { placesQuery } from "../agents/queries"
import { projectQuery } from "../agents/same-project"
import { useContinue } from "../agents/use-continue"

/** Who writes meanwhile is told nothing late. */
const WAIT_MS = 4000
const RECENT = 5

type NewerNoticeProps = {
  place: Place
  /** The folder there that is chosen on the page. */
  path: string
  onWorkThere: (computer: string | undefined) => void
}

/** Over the composer of a new chat, when another computer has newer work on the project than the folder that is chosen. */
export function NewerNotice({ place, path, onWorkThere }: NewerNoticeProps) {
  const { places } = useNodes()
  const { active } = usePage()
  const own = placeKey(place)
  const { data } = useQuery({
    ...onComputersQuery(places, place, path, WAIT_MS),
    enabled: active && canSay(place) && places.filter(canSay).length > 1,
  })
  const seen = Object.fromEntries(
    Object.entries(data?.seen ?? {}).filter(([key]) => places.some((one) => placeKey(one) === key && canSay(one))),
  )
  if (!seen[own]) return null
  const newer = newestFor(seen, own)
  const [first] = newer
  if (first === undefined) return null
  const from = places.filter((one) => newer.includes(placeKey(one)))
  const { state } = seen[first]!
  return (
    <div data-slot="newer-work">
      {newer.length > 1 ? (
        <Notice>
          <ComputerIcon place={from[0]!} size={32} />
          <Words title={`${from.map(computerName).join(" and ")} have newer work`} detail="Each has something else" />
        </Notice>
      ) : (
        <Newer
          key={`${first} ${state.chat}`}
          from={from[0]!}
          news={newsIn(state, standingsTo(seen, own)[first]!)}
          chat={state.chat}
          {...{ place, path, onWorkThere }}
        />
      )}
    </div>
  )
}

const Words = ({ title, detail }: { title: string; detail: string }) => (
  <div data-part="words">
    <b>{title}</b>
    <small>{detail}</small>
  </div>
)

type NewerProps = NewerNoticeProps & { from: Place; news: string; chat: string | undefined }

function Newer({ from, news, chat: id, place, path, onWorkThere }: NewerProps) {
  const chat = useAnySession(id ?? "")
  const move = useContinue(chat)
  const canMove = chat !== undefined && move?.canTake(place) === true
  const [target, setTarget] = useState<Target>({ near: path, into: "copy" })
  const [isMoving, setMoving] = useState(false)
  const isThere = useRef(true)
  useEffect(() => {
    isThere.current = true
    return () => void (isThere.current = false)
  }, [])
  const phone = useMode() === "stack"
  const name =
    target.near !== path
      ? folderName(target.near)
      : target.into === "beside"
        ? "a new folder"
        : phone
          ? computerInWords(place)
          : undefined
  return (
    <Notice>
      <ComputerIcon place={from} size={32} />
      <Words
        title={`${computerName(from)} has newer work`}
        detail={[news, canMove && chat.title].filter(Boolean).join(" · ")}
      />
      {canMove ? (
        <span data-part="split">
          <Button
            disabled={isMoving}
            onClick={() => {
              setMoving(true)
              void move
                .moveTo(place, target, { isWanted: () => isThere.current })
                .finally(() => isThere.current && setMoving(false))
            }}
          >
            {isMoving && <Spinner />}
            <span className="truncate">{name === undefined ? "Move chat here" : `Move chat to ${name}`}</span>
          </Button>
          <Where {...{ from, place, path, target }} chat={chat.id} disabled={isMoving} onChoose={setTarget} />
        </span>
      ) : (
        <Button onClick={() => onWorkThere(from.id)}>Work there</Button>
      )}
    </Notice>
  )
}

type WhereProps = {
  from: Place
  chat: string
  place: Place
  path: string
  target: Target
  disabled: boolean
  onChoose: (target: Target) => void
}

/** The arrow beside the button: another folder than the one that is chosen on the page. */
function Where({ from, chat, place, path, target, disabled, onChoose }: WhereProps) {
  const phone = useMode() === "stack"
  const queries = useQueryClient()
  const [open, setOpen] = useState<"ways" | "folder">()
  // Its name is that computer's to say, and is only asked for once somebody wants to see it.
  const { data: found } = useQuery({
    ...placesQuery(from, chat, place.view.device ?? "", path),
    enabled: open === "ways",
  })
  const choose = (to: Target) => {
    onChoose(to)
    setOpen(undefined)
  }
  const chooseFolder = async (near: string) => {
    setOpen(undefined)
    try {
      // In the same project it is that one, and any other folder is where the new one comes.
      const [own, its] = await Promise.all([path, near].map((one) => queries.fetchQuery(projectQuery(place, one))))
      const isSame = its?.roots.some((root) => own?.roots.includes(root))
      onChoose({ near, into: isSame ? "copy" : "beside" })
    } catch (error) {
      tell(error as Error)
    }
  }
  const ways = [
    {
      ...{ name: folderName(path), says: "On a new branch", to: { near: path, into: "copy" } as const },
      icon: <FolderIcon place={place} path={path} size={phone ? "row" : 20} />,
    },
    {
      ...{ name: found ? folderName(found.beside) : "New folder", to: { near: path, into: "beside" } as const },
      ...{ says: `New folder beside ${folderName(path)}` },
      icon: phone ? <Sticker kind="folder" size="row" /> : <FolderPlusIcon />,
    },
  ]
  const recent = [...new Set(place.view.sessions.flatMap(({ cwd, noFolder }) => (noFolder ? [] : [cwd])))]
  const arrow = <Button aria-label="Choose where" disabled={disabled} />
  return (
    <>
      {phone ? (
        <Button aria-label="Choose where" disabled={disabled} onClick={() => setOpen("ways")}>
          <ChevronDownIcon />
        </Button>
      ) : (
        <DropdownMenu open={open === "ways"} onOpenChange={(to) => setOpen(to ? "ways" : undefined)}>
          <DropdownMenuTrigger render={arrow}>
            <ChevronDownIcon />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" side="top" className="w-104">
            {ways.map(({ name, says, icon, to }) => (
              <DropdownMenuItem key={to.into} onClick={() => choose(to)}>
                {icon}
                <span className="truncate">{name}</span>
                <span className="ml-auto flex-none text-muted-foreground">{says}</span>
              </DropdownMenuItem>
            ))}
            <DropdownMenuItem onClick={() => setTimeout(() => setOpen("folder"))}>
              <FolderOpenIcon />
              Another folder…
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      <Dialog open={open === "folder" || (phone && open === "ways")} onOpenChange={(to) => !to && setOpen(undefined)}>
        <DialogContent>
          {open === "folder" ? (
            <FolderChoices
              place={place}
              value={undefined}
              recent={recent.slice(0, RECENT)}
              title={`Folder on ${computerInWords(place)}`}
              onChoose={(near) => near !== undefined && void chooseFolder(near)}
            />
          ) : (
            <>
              <DialogHeader>
                <DialogTitle>Move to</DialogTitle>
              </DialogHeader>
              <Actions>
                {ways.map(({ name, says, icon, to }) => (
                  <Action
                    key={to.into}
                    icon={icon}
                    name={name}
                    detail={says}
                    chosen={target.near === path && target.into === to.into}
                    onClick={() => choose(to)}
                  />
                ))}
                <Action
                  icon={<Sticker kind="folder" size="row" />}
                  name="Another folder"
                  end={<ChevronRightIcon className="size-4 text-muted-foreground" />}
                  onClick={() => setOpen("folder")}
                />
              </Actions>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}
