import { dlopen, FFIType } from "bun:ffi";

import { answerOf } from "../programs";

/** What the hardware says, so that nothing an agent sends an app counts. */
const HARDWARE = 1;
/** The buttons of the mouse, a key, the wheel. To move the mouse does nothing yet. */
const KINDS = [1, 3, 10, 22];

type Since = (state: number, kind: number) => number;
let since: Since | undefined | null = null;

function load(): Since | undefined {
  if (process.platform !== "darwin") return undefined;
  try {
    const path = "/System/Library/Frameworks/CoreGraphics.framework/CoreGraphics";
    const { symbols } = dlopen(path, {
      CGEventSourceSecondsSinceLastEventType: { args: [FFIType.i32, FFIType.u32], returns: FFIType.f64 },
    });
    return symbols.CGEventSourceSecondsSinceLastEventType;
  } catch {
    return undefined;
  }
}

/** For how many ms the person has pressed and typed nothing on this computer. Infinity where nobody says so. */
export function restedMs(): number {
  if (since === null) since = load();
  const read = since;
  return read ? Math.min(...KINDS.map((kind) => read(HARDWARE, kind))) * 1000 : Infinity;
}

const said = async (...words: string[]): Promise<string> =>
  (await answerOf(["lsappinfo", ...words], process.env))?.text.trim() ?? "";

/** The app that a Mac has in front, by a name that is good until it ends. "" where nobody says so. */
export const frontApp = (): Promise<string> => said("front");
/** Where that app is. */
export async function pathOfApp(name: string): Promise<string | undefined> {
  return /bundle path="([^"]+)"/.exec(await said("info", "-only", "bundlepath", name))?.[1];
}
export async function frontPath(): Promise<string | undefined> {
  return process.platform === "darwin" ? await pathOfApp(await frontApp()) : undefined;
}
