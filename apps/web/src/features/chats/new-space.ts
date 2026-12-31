import type { ChosenIcon } from "@veynode/protocol"
import { atom } from "jotai"

/** What the person says of a space before it is there. It stays while they look elsewhere. */
/** The form that opens it: the name is in another place of the page than its button. */
export const SPACE_FORM = "new-space"

export const newSpaceAtom = atom<{ title: string; icon?: ChosenIcon | undefined }>({ title: "" })
