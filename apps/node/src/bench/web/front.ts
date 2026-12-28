import { dlopen, ptr } from "bun:ffi";

import { isWindows } from "../../programs";

/**
 * Lets the window come to the front, which is another program's. Windows does that only for the one that had the last
 * input, and the person pressed something in the Explorer or their browser: so this gets one first, of a mouse that does not move.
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
