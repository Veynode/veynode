import { dlopen, FFIType } from "bun:ffi";

/** So long a display that was asleep is waited for. */
const WAKE_MS = 3_000;

function isAsleep(): boolean {
  const { symbols, close } = dlopen("/System/Library/Frameworks/CoreGraphics.framework/CoreGraphics", {
    CGMainDisplayID: { args: [], returns: FFIType.u32 },
    CGDisplayIsAsleep: { args: [FFIType.u32], returns: FFIType.i32 },
  });
  const is = symbols.CGDisplayIsAsleep(symbols.CGMainDisplayID()) !== 0;
  close();
  return is;
}

/** A Mac records nothing of a display that is off, as that of a locked one soon is: the engine would not start. */
export async function wakeDisplay(): Promise<void> {
  if (!isAsleep()) return;
  // As if the person had touched it.
  Bun.spawn(["/usr/bin/caffeinate", "-u", "-t", "2"]).unref();
  const late = Date.now() + WAKE_MS;
  while (isAsleep() && Date.now() < late) await Bun.sleep(100);
}

/** The engine ends when the display turns off, so it stays on as long as that program runs. */
export function holdDisplay(pid: number): void {
  Bun.spawn(["/usr/bin/caffeinate", "-d", "-w", String(pid)]).unref();
}
