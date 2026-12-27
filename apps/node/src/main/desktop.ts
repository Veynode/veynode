import { dlopen, ptr } from "bun:ffi";
import { existsSync } from "node:fs";
import { join } from "node:path";

import { appsFolder, placed } from "../bench/web/app-place";
import { isWindows } from "../programs";
import { replaceFile } from "../store/json-file";
import type { AskNode } from "./ask-node";
import { agrees, type Person } from "./person";

const WHERE =
  process.platform === "darwin"
    ? "your Applications folder"
    : isWindows
      ? "the Start menu"
      : "the menu of your desktop";

const ASKED = "app-asked.json";

/** Once: whoever does not want it is not asked each time, and whoever throws it away has said so. */
export async function wantsApp(home: string, somebody: Person | undefined): Promise<boolean> {
  const file = join(home, ASKED);
  if (!somebody || existsSync(file) || placed(appsFolder())) return false;
  const wants = await agrees(somebody, `Add Veynode to ${WHERE}, to open it from there and not with this command?`);
  replaceFile(file, JSON.stringify({ wants }));
  if (!wants) console.log("Later you can add it in Settings, Browser");
  return wants;
}

/**
 * Lets the window come to the front, which is another program's. Windows does that only for the one that had the last
 * input, and the person pressed something in the Explorer: so this gets one first, of a mouse that does not move.
 */
export function letToFront(): void {
  if (!isWindows) return;
  try {
    const { symbols, close } = dlopen("user32.dll", {
      SendInput: { args: ["u32", "ptr", "i32"], returns: "u32" },
      AllowSetForegroundWindow: { args: ["u32"], returns: "bool" },
    });
    // An `INPUT` of a mouse, which is 0 in all of it.
    const nothing = new Uint8Array(40);
    symbols.SendInput(1, ptr(nothing), nothing.length);
    symbols.AllowSetForegroundWindow(0xffffffff);
    close();
  } catch (error) {
    // Its icon blinks then.
    console.error("The window may stay behind the others:", error);
  }
}

/**
 * `vn desktop`: has the node that runs here open its window. The first time it gets the browser for that. `isApp`: the
 * person wants it with their other apps. The window then runs from there, so that comes first.
 */
export async function openDesktop(ask: AskNode, isApp = false): Promise<void> {
  const isTerminal = process.stdout.isTTY === true;
  let told = false;
  const hear: Parameters<AskNode>[2] = (message) => {
    if (message.event !== "web_engines" || message.webEngines.own.coming === undefined) return;
    const { coming, bytes } = message.webEngines.own;
    const what = `Getting Electron, which the window needs once (${Math.round(bytes / 1e6)} MB)`;
    if (isTerminal) process.stdout.write(`\r${what} … ${Math.floor(coming * 100)}%`);
    else if (!told) console.log(what);
    told = true;
  };
  const endLine = () => void (told && isTerminal && process.stdout.write("\n"));
  if (isApp)
    await ask("window/place", { on: true }, hear)
      .finally(endLine)
      .then(
        () => console.log(`Added: ${placed(appsFolder())}`),
        (error: Error) => console.error(`It could not be added: ${error.message}`),
      );
  told = false;
  letToFront();
  await ask("window/open", {}, hear).finally(endLine);
}
