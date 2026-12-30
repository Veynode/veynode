import type { Session } from "@veynode/protocol"
import {
  copyText,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from "@veynode/ui"

import { useNode, useOwnName } from "../../data/node"
import { placeKey } from "../../data/nodes"
import { useAppNavigator } from "../../navigation"
import { AgentIcon } from "../../shell/AgentIcon"
import { ComputerIcon } from "../../shell/ComputerIcon"
import { computerName } from "./folder-name"
import { useAgentChoice } from "./use-agent-choice"
import { useArchive } from "./use-archive"
import { useContinue } from "./use-continue"
import { useDuplicate } from "./use-duplicate"
import { useFind } from "./use-find"
import { useOwnWindow } from "./use-own-window"
import { usePin } from "./use-pin"

/** What each is called, in the menu and in the dialog. */
export const NAMES = {
  rename: "Rename",
  pin: "Pin",
  unpin: "Unpin",
  find: "Find in chat",
  agent: "Agent",
  icon: "Change icon",
  window: "Open in new window",
  duplicate: "Duplicate",
  move: "Continue on",
  copy: "Copy folder path",
  report: "Report an answer",
  archive: "Archive",
  unarchive: "Unarchive",
  remove: "Delete",
}

/**
 * What can be done with a session, wherever it is offered. `replace`: from a dialog, which the next one takes the place
 * of. Closing the one and then opening the other takes a turn, and iOS has no keyboard for a field that comes after it.
 */
export function useSessionActions({ replace = false } = {}) {
  const navigator = useAppNavigator()
  const { isHere } = useOwnName()
  const isStoreApp = useNode().update?.fromStore === true && isHere
  const open = (overlay: string) => (session: Session) => navigator.openOverlay(overlay, { param: session.id, replace })
  return {
    rename: open("rename"),
    changeAgent: open("chat-agent"),
    continueOn: open("continue-on"),
    changeIcon: open("session-icon"),
    /**
     * Of a chat: in a terminal nobody knows what an agent wrote. Only in the app from the Microsoft Store, whose policy
     * 11.16 wants it of apps with generative AI.
     */
    report: isStoreApp ? open("report") : undefined,
    copyPath: ({ cwd }: Session) => void copyText(cwd),
    /** Asks first. */
    remove: open("delete-chat"),
  }
}

/** As the items of a menu, on a wide screen: there a title is changed where it stands. */
export function SessionMenuItems({ session, onRename }: { session: Session; onRename: () => void }) {
  const { changeIcon, copyPath, report, remove } = useSessionActions()
  const choice = useAgentChoice(session)
  const archive = useArchive(session)
  const duplicate = useDuplicate(session)
  const move = useContinue(session)
  const find = useFind(session)
  const pin = usePin(session)
  const openWindow = useOwnWindow(session)
  return (
    <>
      <DropdownMenuItem onClick={onRename}>{NAMES.rename}</DropdownMenuItem>
      <DropdownMenuItem onClick={() => changeIcon(session)}>{NAMES.icon}</DropdownMenuItem>
      {pin && <DropdownMenuItem onClick={pin.change}>{pin.isPinned ? NAMES.unpin : NAMES.pin}</DropdownMenuItem>}
      {openWindow && <DropdownMenuItem onClick={openWindow}>{NAMES.window}</DropdownMenuItem>}
      {find && <DropdownMenuItem onClick={find}>{NAMES.find}</DropdownMenuItem>}
      {choice && (
        <DropdownMenuSub>
          <DropdownMenuSubTrigger value={choice.agent.name} disabled={choice.isBusy}>
            <span className="flex-none">{NAMES.agent}</span>
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent className="w-52">
            <DropdownMenuRadioGroup value={choice.agent.id} onValueChange={(id: string) => choice.choose(id)}>
              {choice.agents.map(({ id, name }) => (
                <DropdownMenuRadioItem key={id} value={id} closeOnClick>
                  <AgentIcon agent={id} />
                  <span className="truncate">{name}</span>
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuSubContent>
        </DropdownMenuSub>
      )}
      {duplicate && (
        <DropdownMenuItem disabled={duplicate.isBusy} onClick={duplicate.start}>
          {NAMES.duplicate}
        </DropdownMenuItem>
      )}
      {move?.back && (
        <DropdownMenuItem disabled={!move.back.canStart} onClick={move.back.start}>
          <span className="truncate">{move.back.name}</span>
          {move.back.why && <span className="ml-auto flex-none text-muted-foreground">{move.back.why}</span>}
        </DropdownMenuItem>
      )}
      {move && (
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>{NAMES.move}</DropdownMenuSubTrigger>
          <DropdownMenuSubContent className="w-64">
            {move.places.map((place) => (
              <DropdownMenuItem
                key={placeKey(place)}
                disabled={!move.canTake(place)}
                onClick={() => move.choose(place)}
              >
                <ComputerIcon place={place} size={20} />
                <span className="truncate">{computerName(place)}</span>
                <span className="ml-auto flex-none text-muted-foreground">{move.whyNot(place)}</span>
              </DropdownMenuItem>
            ))}
          </DropdownMenuSubContent>
        </DropdownMenuSub>
      )}
      <DropdownMenuItem onClick={() => copyPath(session)}>{NAMES.copy}</DropdownMenuItem>
      {report && session.agent !== undefined && (
        <DropdownMenuItem onClick={() => report(session)}>{NAMES.report}</DropdownMenuItem>
      )}
      {archive && (
        <DropdownMenuItem disabled={archive.isBusy} onClick={archive.change}>
          {archive.isArchived ? NAMES.unarchive : NAMES.archive}
        </DropdownMenuItem>
      )}
      <DropdownMenuItem variant="destructive" onClick={() => remove(session)}>
        {NAMES.remove}
      </DropdownMenuItem>
    </>
  )
}
