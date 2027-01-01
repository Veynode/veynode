import { tell } from "../../../shell/tell"
import type { LivePage } from "./page"

/** Writes what is on the clipboard of this device where the focus of the page is. Only in the press itself. */
export const pasteInto = (page: LivePage) => void navigator.clipboard.readText().then((text) => page.write(text), tell)
