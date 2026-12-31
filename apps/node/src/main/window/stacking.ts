import { execFile } from "node:child_process";

/** A window on the screen, as macOS lists them: the front one first. */
export type Stacked = {
  number: number;
  pid: number;
  box: { x: number; y: number; width: number; height: number };
};

/** Ordinary windows only: what floats over them, such as the Dock or a menu, takes no tab. It needs no permission. */
const SCRIPT = `
ObjC.import("CoreGraphics");
ObjC.bindFunction("CFMakeCollectable", ["id", ["void *"]]);
const on = $.kCGWindowListOptionOnScreenOnly | $.kCGWindowListExcludeDesktopElements;
JSON.stringify(ObjC.deepUnwrap($.CFMakeCollectable($.CGWindowListCopyWindowInfo(on, 0)))
  .filter((w) => w.kCGWindowLayer === 0 && w.kCGWindowAlpha > 0)
  .map(({ kCGWindowNumber: number, kCGWindowOwnerPID: pid, kCGWindowBounds: b }) =>
    ({ number, pid, box: { x: b.X, y: b.Y, width: b.Width, height: b.Height } })))`;

const ASK_MS = 1000;

/** Electron says where its own windows are, and not which other apps' lie over them. Undefined: it cannot be told. */
export function stacking(): Promise<Stacked[] | undefined> {
  if (process.platform !== "darwin") return Promise.resolve(undefined);
  return new Promise((resolve) =>
    execFile("/usr/bin/osascript", ["-l", "JavaScript", "-e", SCRIPT], { timeout: ASK_MS }, (error, out) => {
      try {
        resolve(error ? undefined : (JSON.parse(out) as Stacked[]));
      } catch {
        resolve(undefined);
      }
    }),
  );
}

/**
 * Which window is seen at this point: its number. `own`: those of the app in this process; any other window of its
 * process, such as the picture that flies into one, is looked through. Undefined: none of the app's.
 */
export function seenAt(
  list: Stacked[],
  { x, y }: { x: number; y: number },
  pid: number,
  own: number[],
): number | undefined {
  const top = list.find(
    ({ box, ...window }) =>
      x >= box.x &&
      x < box.x + box.width &&
      y >= box.y &&
      y < box.y + box.height &&
      (window.pid !== pid || own.includes(window.number)),
  );
  return top && own.includes(top.number) ? top.number : undefined;
}
