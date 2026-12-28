/**
 * What only a computer with Windows has beside the node: the program that hears both Ctrl keys, the one beside the clock
 * and the one through which a page speaks.
 */
import { join } from "node:path";

import { buildTray } from "./build-tray";
import { buildVoiceForWindows } from "./build-voice-windows";
import { buildWindowKeys } from "./build-window-keys";

/** `kind`: win32-x64 or win32-arm64. */
export async function bringForWindows(dist: string, kind: string): Promise<void> {
  await buildWindowKeys(join(dist, "window-keys.exe"), kind);
  await buildTray(join(dist, "tray.exe"), kind);
  await buildVoiceForWindows(join(dist, "voice.exe"), kind);
}
