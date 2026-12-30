import { atom } from "jotai"

import { orElse, savedAtom } from "../../shell/use-saved"

/** Whether files such as `.env` come along to another computer. They have keys in them, so it is the person's to say. */
export const bringsEnvAtom = savedAtom("move-brings-env", orElse<boolean>(false))
/** Whether the packages of the project are installed there. */
export const installsAtom = savedAtom("move-installs", orElse<boolean>(true))

/** Where a chat goes at another computer: the folder there with the project itself, on a new branch, or a new one beside it. */
export type Target = { near: string; into: "copy" | "beside" }
/** What the person had chosen before the dialog had to ask something. It is not in the address: that names no folders. */
export const targetAtom = atom<(Target & { sessionId: string }) | undefined>(undefined)
