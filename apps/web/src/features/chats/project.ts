/** A folder that the person wants to work in, on the computer where they said so. Undefined: in none. */
type Project = { on: string; cwd: string | undefined }

type There = {
  cwd: string | undefined
  /** What it stands for. */
  of: Project
  /** The page began with it, or the person chose it: nothing takes its place but another choice. */
  own?: true
  /** That project is not there: it is the last one used there. */
  other?: true
}

/** In which folder a new chat begins on each computer that was chosen for it, by `placeKey`. */
export type Folders = { on: string; project: Project; there: Record<string, There> }

export const beginWith = (on: string, cwd: string | undefined): Folders => {
  const project = { on, cwd }
  return { on, project, there: { [on]: { cwd, of: project, own: true } } }
}

/** The one on the computer that is chosen now. Undefined: it has to be asked for it. */
export const folderThere = ({ on, there }: Folders): There | undefined => there[on]

const withThere = (now: Folders, folder: There): Folders => ({ ...now, there: { ...now.there, [now.on]: folder } })

/**
 * Another computer is chosen. One where a folder was begun with or chosen has that again. What was found on one stays
 * for as long as it is about the same project.
 */
export function goTo({ project, there }: Folders, on: string): Folders {
  const known = there[on]
  if (known && (known.own || known.of === project)) return { on, project: known.of, there }
  const { [on]: _, ...others } = there
  const next = { on, project, there: others }
  // No folder is the same everywhere.
  return project.cwd === undefined ? withThere(next, { cwd: undefined, of: project }) : next
}

/** The person has chosen one on this computer. */
export const choose = (now: Folders, cwd: string | undefined): Folders => {
  const project = { on: now.on, cwd }
  return withThere({ ...now, project }, { cwd, of: project, own: true })
}

/** Where that project is on that computer. One that comes too late changes nothing: `asked` is over then. */
export function found(
  now: Folders,
  asked: Pick<Folders, "on" | "project">,
  folder: Omit<There, "of" | "own">,
): Folders {
  if (now.on !== asked.on || now.project !== asked.project || folderThere(now)) return now
  return withThere(now, { ...folder, of: now.project })
}
