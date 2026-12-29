import { orElse, savedAtom } from "../../shell/use-saved"

/** Whether files such as `.env` come along to another computer. They have keys in them, so it is the person's to say. */
export const bringsEnvAtom = savedAtom("move-brings-env", orElse<boolean>(false))
/** Whether the packages of the project are installed there. */
export const installsAtom = savedAtom("move-installs", orElse<boolean>(true))
