import type { DesktopSystem, DesktopWindow } from "@veynode/protocol"

const [ZERO, ONE] = ["\u200b", "\u200c"]
const BITS = 32
const TRIES = 4
/** So long a browser may take to give its window the title of the page. */
const WAIT_MS = 250

/** Nobody sees it in a title, and no other page has the same. */
const newMark = (): string =>
  Array.from(crypto.getRandomValues(new Uint8Array(BITS)), (byte) => (byte & 1 ? ONE : ZERO)).join("")

const systemHere = (): DesktopSystem =>
  /Mac/.test(navigator.userAgent) ? "mac" : /Windows/.test(navigator.userAgent) ? "windows" : "linux"

/**
 * Whether this page is open in a window of the computer that it shows. The address does not say so where it is that of a
 * gateway. So the title of this page has a mark for a moment, and that computer is asked for the titles of its windows.
 * False also where nobody can tell.
 */
export async function isSameComputer(system: DesktopSystem, windows: () => Promise<DesktopWindow[]>): Promise<boolean> {
  if (system !== systemHere() || !matchMedia("(pointer: fine)").matches) return false
  const mark = newMark()
  try {
    for (let tries = 0; tries < TRIES; tries++) {
      // The page may get another title meanwhile.
      if (!document.title.includes(mark)) document.title += mark
      await new Promise((done) => setTimeout(done, WAIT_MS))
      if ((await windows()).some(({ title }) => title.includes(mark))) return true
    }
    return false
  } catch {
    return false
  } finally {
    document.title = document.title.replace(mark, "")
  }
}
