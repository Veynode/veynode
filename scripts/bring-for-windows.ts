/**
 * What only a computer with Windows has beside the node: the program that hears both Ctrl keys, the one beside the clock,
 * the one through which a page speaks, the one that drags files and the one that unlocks from afar.
 */
import { join } from "node:path";

import { buildFileDragForWindows } from "./build-file-drag-windows";
import { buildTray } from "./build-tray";
import { buildUnlock } from "./build-unlock";
import { buildVoiceForWindows } from "./build-voice-windows";
import { buildWindowKeys } from "./build-window-keys";

/** `kind`: win32-x64 or win32-arm64. */
export async function bringForWindows(dist: string, kind: string): Promise<void> {
  await buildWindowKeys(join(dist, "window-keys.exe"), kind);
  await buildTray(join(dist, "tray.exe"), kind);
  await buildVoiceForWindows(join(dist, "voice.exe"), kind);
  await buildFileDragForWindows(join(dist, "file-drag.exe"), kind);
  await buildUnlock(join(dist, "unlock.exe"), kind);
}
