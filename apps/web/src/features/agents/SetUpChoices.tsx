import { bytesInWords } from "@veynode/chat"
import {
  Action,
  Actions,
  Button,
  DialogFooter,
  DialogHeader,
  DialogScroll,
  DialogTitle,
  Item,
  ItemContent,
  ItemMedia,
  ItemTitle,
  PageRow,
  Sticker,
  SwitchAction,
} from "@veynode/ui"
import { useState } from "react"

import { type Place, placeKey } from "../../data/nodes"
import { ComputerIcon } from "../../shell/ComputerIcon"
import { homely } from "../../shell/homely"
import { computerInWords, computerName } from "./folder-name"
import { FolderChoices } from "./FolderPicker"
import { envInWords, type SetsUpThere } from "./use-set-up"

const RECENT = 5

/** What comes along with a project, from where, and into which folder: in a dialog. */
export function SetUpChoices({ to, setUp, onStart }: { to: Place; setUp: SetsUpThere; onStart: () => void }) {
  const [asks, setAsks] = useState<"from" | "folder">()
  const { name, from, sources, about, folder, isAway, choices } = setUp
  const there = computerInWords(to)
  if (asks === "folder") {
    const used = to.view.sessions.flatMap(({ cwd, noFolder }) => (noFolder ? [] : [cwd]))
    return (
      <div className="grid h-[32rem] max-h-full grid-rows-[auto_minmax(0,1fr)_auto] gap-4">
        <FolderChoices
          place={to}
          value={undefined}
          recent={[...new Set(used)].slice(0, RECENT)}
          title={`Folder on ${there} for ${name}`}
          onChoose={(path) => {
            choices.setUnder(path)
            setAsks(undefined)
          }}
        />
      </div>
    )
  }
  if (asks === "from")
    return (
      <>
        <DialogHeader>
          <DialogTitle>From</DialogTitle>
        </DialogHeader>
        <Actions>
          {sources.map(({ place, path }) => (
            <Action
              key={placeKey(place)}
              icon={<ComputerIcon place={place} size="row" />}
              name={computerName(place)}
              detail={place.view.status === "online" ? homely(path) : "Offline. It comes once that is back"}
              chosen={place === from.place}
              onClick={() => {
                setUp.chooseFrom(place)
                setAsks(undefined)
              }}
            />
          ))}
        </Actions>
      </>
    )
  const computer = <ComputerIcon place={from.place} size="row" />
  const source = [computerName(from.place), about && bytesInWords(about.bytes)].filter(Boolean).join(" · ")
  const { changes = 0, env = [], installs } = about ?? {}
  return (
    <>
      <DialogHeader>
        <DialogTitle>
          Set up {name} on {there}
        </DialogTitle>
      </DialogHeader>
      <DialogScroll className="flex flex-col gap-3 *:flex-none">
        <Actions>
          {sources.length > 1 ? (
            <PageRow icon={computer} name="From" value={source} onClick={() => setAsks("from")} />
          ) : (
            <div role="listitem">
              <Item size="sm">
                <ItemMedia variant="icon">{computer}</ItemMedia>
                <ItemContent>
                  <ItemTitle>From</ItemTitle>
                </ItemContent>
                <span className="text-muted-foreground">{source}</span>
              </Item>
            </div>
          )}
          <PageRow
            icon={<Sticker kind="folder" size="row" />}
            name="Folder"
            value={folder && homely(folder)}
            onClick={() => setAsks("folder")}
          />
        </Actions>
        {(changes > 0 || env.length > 0 || installs) && (
          <Actions>
            {changes > 0 && (
              <SwitchAction
                name="Changes not committed"
                detail={changes === 1 ? "1 file" : `${changes} files`}
                checked={choices.bringsChanges}
                onChange={choices.setBringsChanges}
              />
            )}
            <BringSwitches env={env} command={installs} {...choices} />
          </Actions>
        )}
      </DialogScroll>
      <DialogFooter>
        <Button size="lg" onClick={onStart}>
          {isAway ? "Set up later" : "Set up"}
        </Button>
      </DialogFooter>
    </>
  )
}

type BringSwitchesProps = Pick<SetsUpThere["choices"], "bringsEnv" | "setBringsEnv" | "installs" | "setInstalls"> & {
  env: string[]
  command: string | undefined
}

/** Rows for what a project does not have in Git, where there is some of it. */
export function BringSwitches({ env, command, bringsEnv, setBringsEnv, installs, setInstalls }: BringSwitchesProps) {
  return (
    <>
      {env.length > 0 && (
        <SwitchAction
          name={`Bring ${envInWords(env)} along`}
          detail={env.length === 1 ? "Git ignores it, and it may have keys in it" : env.join(", ")}
          checked={bringsEnv}
          onChange={setBringsEnv}
        />
      )}
      {command && (
        <SwitchAction name="Install dependencies" detail={command} checked={installs} onChange={setInstalls} />
      )}
    </>
  )
}
