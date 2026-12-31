import { type OverlayComponent, useStackState } from "@veynode/navigation/react"
import { Action, Actions, DialogSubject, PageRow } from "@veynode/ui"
import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  BotIcon,
  CopyIcon,
  AppWindowIcon,
  CopyPlusIcon,
  FlagIcon,
  LaptopIcon,
  PaletteIcon,
  PencilIcon,
  PinIcon,
  PinOffIcon,
  TextSearchIcon,
  Trash2Icon,
  Undo2Icon,
} from "lucide-react"

import { sessionPages } from "../../navigation"
import { Missing } from "../../shell/Missing"
import { useSessionOf } from "../../shell/use-session-of"
import { useWhere } from "./folder-name"
import { NAMES, useSessionActions } from "./SessionActions"
import { SessionIcon } from "./SessionIcon"
import { useAgentChoice } from "./use-agent-choice"
import { useArchive } from "./use-archive"
import { useContinue } from "./use-continue"
import { useDuplicate } from "./use-duplicate"
import { useFind } from "./use-find"
import { useOwnWindow } from "./use-own-window"
import { usePin } from "./use-pin"

/** What can be done with a session, as a dialog, for a phone. */
export const SessionDialog: OverlayComponent = ({ overlay, close }) => {
  const { session, missing } = useSessionOf(overlay)
  const { rename, changeAgent, changeIcon, continueOn, copyPath, report, remove } = useSessionActions({ replace: true })
  const choice = useAgentChoice(session)
  const archive = useArchive(session)
  const duplicate = useDuplicate(session)
  const move = useContinue(session)
  const find = useFind(session)
  const pin = usePin(session)
  const openWindow = useOwnWindow(session)
  const where = useWhere()
  // Then its agent is changed in the composer, and what is only about its row in the list is not here.
  const isOpen = useStackState().stack.some(
    ({ name, params }) => name === sessionPages.session && params.sessionId === session?.id,
  )
  if (!session) return <Missing>{missing}</Missing>
  return (
    <>
      <DialogSubject icon={<SessionIcon session={session} size={28} />} name={session.title} place={where(session)} />
      <div className="flex flex-col gap-3">
        <Actions>
          <Action icon={<PencilIcon />} name={NAMES.rename} onClick={() => rename(session)} />
          <Action icon={<PaletteIcon />} name={NAMES.icon} onClick={() => changeIcon(session)} />
          {pin && !isOpen && (
            <Action
              icon={pin.isPinned ? <PinOffIcon /> : <PinIcon />}
              name={pin.isPinned ? NAMES.unpin : NAMES.pin}
              onClick={() => {
                close()
                pin.change()
              }}
            />
          )}
          {openWindow && (
            <Action
              icon={<AppWindowIcon />}
              name={NAMES.window}
              onClick={() => {
                close()
                openWindow()
              }}
            />
          )}
          {find && (
            <Action
              icon={<TextSearchIcon />}
              name={NAMES.find}
              onClick={() => {
                close()
                find()
              }}
            />
          )}
          {choice && !isOpen && (
            <PageRow
              icon={<BotIcon />}
              name={NAMES.agent}
              value={choice.agent.name}
              disabled={choice.isBusy}
              onClick={() => changeAgent(session)}
            />
          )}
          {duplicate && (
            <Action
              icon={<CopyPlusIcon />}
              name={NAMES.duplicate}
              disabled={duplicate.isBusy}
              onClick={() => {
                close()
                duplicate.start()
              }}
            />
          )}
          {move?.back && (
            <Action
              icon={<Undo2Icon />}
              name={move.back.name}
              end={move.back.why && <span className="flex-none text-muted-foreground">{move.back.why}</span>}
              disabled={!move.back.canStart}
              onClick={() => {
                close()
                void move.back?.start()
              }}
            />
          )}
          {move && (
            <PageRow icon={<LaptopIcon />} name={NAMES.move} value={undefined} onClick={() => continueOn(session)} />
          )}
          <Action
            icon={<CopyIcon />}
            name={NAMES.copy}
            onClick={() => {
              copyPath(session)
              close()
            }}
          />
          {report && session.agent !== undefined && (
            <Action icon={<FlagIcon />} name={NAMES.report} onClick={() => report(session)} />
          )}
          {archive && (
            <Action
              icon={archive.isArchived ? <ArchiveRestoreIcon /> : <ArchiveIcon />}
              name={archive.isArchived ? NAMES.unarchive : NAMES.archive}
              disabled={archive.isBusy}
              onClick={() => {
                close()
                archive.change()
              }}
            />
          )}
        </Actions>
        <Actions destructive>
          <Action icon={<Trash2Icon />} name={NAMES.remove} onClick={() => remove(session)} />
        </Actions>
      </div>
    </>
  )
}
