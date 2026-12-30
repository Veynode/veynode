import { orElse, savedAtom } from "../../shell/use-saved"

/** What is copied on one of the two computers can be pasted on the other. */
export const sharesClipboardAtom = savedAtom("desktop-clipboard", orElse<boolean>(true), true)
/** The left Ctrl of a keyboard without ⌘ is that key on a Mac. */
export const swapsControlAtom = savedAtom("desktop-control", orElse<boolean>(true), true)
/** Two fingers on this computer's trackpad make the picture larger. */
export const pinchesAtom = savedAtom("desktop-pinch", orElse<boolean>(true), true)
