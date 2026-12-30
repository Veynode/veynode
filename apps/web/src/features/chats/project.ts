/** A folder that the person wants to work in, on the computer where they said so. Undefined: in none. */
type Project = { on: string; cwd: string | undefined }

type There = {
  cwd: string | undefined
  /** The project that it was chosen or found for. */
  of: Project
  /** That one is not there, or nobody could say: this is another folder. */
  other?: true
  /** That one is not there, and can be brought. */
  isMissing?: true
  /** That one is surely not there, and could be brought if no Veynode were too old for it. */
  isTooOld?: boolean
}

/** In which folder a new chat begins on each computer that was chosen for it, by `placeKey`. */
export type Folders = { on: string; project: Project; there: Record<string, There> }

export const beginWith = (on: string, cwd: string | undefined): Folders => {
  const project = { on, cwd }
  return { on, project, there: { [on]: { cwd, of: project } } }
}

/** The one on the computer that is chosen now. Undefined: that has to be asked for the project. */
export const folderThere = ({ on, project, there }: Folders): There | undefined =>
  there[on]?.of === project ? there[on] : undefined

const withThere = (now: Folders, folder: There): Folders => ({ ...now, there: { ...now.there, [now.on]: folder } })

/** Another computer is chosen, for the same project: where that was there already it is in the same folder again. */
export function goTo(now: Folders, on: string): Folders {
  const { [on]: before, ...others } = now.there
  // It may have come meanwhile.
  const next = { ...now, on, there: before?.isMissing ? others : now.there }
  // No folder is the same everywhere.
  return next.project.cwd === undefined ? withThere(next, { cwd: undefined, of: next.project }) : next
}

/** The person has chosen a folder on this computer: from then on that is the project, on all of them. */
export function choose(now: Folders, cwd: string | undefined): Folders {
  const there = folderThere(now)
  // The one that is there already. The others stay as they are too: a certain copy of it, not just any.
  if (there && !there.other && !there.isMissing && there.cwd === cwd) return now
  const project = { on: now.on, cwd }
  return withThere({ ...now, project }, { cwd, of: project })
}

type Asked = Pick<Folders, "on" | "project">
const isOver = (now: Folders, asked: Asked) =>
  now.on !== asked.on || now.project !== asked.project || folderThere(now) !== undefined

/** The project is in this folder of that computer. An answer that comes too late changes nothing: `asked` is over then. */
export const found = (now: Folders, asked: Asked, cwd: string): Folders =>
  isOver(now, asked) ? now : withThere(now, { cwd, of: now.project })

/** It is not there, but another computer can bring it: until the person says otherwise the chat is still for that one. */
export const missing = (now: Folders, asked: Asked): Folders =>
  isOver(now, asked) ? now : withThere(now, { cwd: undefined, of: now.project, isMissing: true })

/** It is not there: then in the folder that one had there before, or else in the `last` one used there. */
export function notFound(now: Folders, asked: Asked, last: string | undefined, isTooOld = false): Folders {
  if (isOver(now, asked)) return now
  const before = now.there[now.on]
  return withThere(now, { cwd: before ? before.cwd : last, of: now.project, other: true, isTooOld })
}
