import { dlopen, FFIType, ptr } from "bun:ffi";

import { answerOf } from "../programs";
import { frontApp, pathOfApp } from "./last-input";

type Place = [x: number, y: number];
type Pointer = { at: () => Place; move: (to: Place) => void };

/** What the person had in front, and where their pointer was. */
export type Desk = {
  /** Undefined: nobody says so here. */
  take: () => Promise<Taken | undefined>;
  /** Brings an app to the front by its name. */
  bring: (app: string) => Promise<void>;
};
/** `isLeft`: nothing else has come to the front since this was asked first. */
export type Taken = { giveBack: () => Promise<void>; isLeft: () => Promise<boolean> };

let pointer: Pointer | undefined | null = null;

function loadPointer(): Pointer | undefined {
  try {
    const frameworks = "/System/Library/Frameworks";
    const { symbols: carbon } = dlopen(`${frameworks}/Carbon.framework/Carbon`, {
      HIGetMousePosition: { args: [FFIType.u32, FFIType.ptr, FFIType.ptr], returns: FFIType.void },
    });
    // A point is two numbers, and goes to a function as two numbers do.
    const { symbols: graphics } = dlopen(`${frameworks}/CoreGraphics.framework/CoreGraphics`, {
      CGWarpMouseCursorPosition: { args: [FFIType.f64, FFIType.f64], returns: FFIType.i32 },
    });
    const screen = 1;
    return {
      at: () => {
        const place = new Float64Array(2);
        carbon.HIGetMousePosition(screen, null, ptr(place));
        return [place[0]!, place[1]!];
      },
      move: ([x, y]) => void graphics.CGWarpMouseCursorPosition(x, y),
    };
  } catch {
    return undefined;
  }
}

/** Of a Mac. Elsewhere the window that was in front stays behind the other one. */
export const macDesk: Desk = {
  take: async () => {
    if (pointer === null) pointer = loadPointer();
    const at = pointer?.at();
    const before = await frontApp();
    const path = await pathOfApp(before);
    if (before === "") return undefined;
    let brought: string | undefined;
    return {
      isLeft: async () => {
        const now = await frontApp();
        brought ??= now;
        return now === brought;
      },
      giveBack: async () => {
        if (at) pointer?.move(at);
        if (path !== undefined && (await frontApp()) !== before) await answerOf(["open", "-a", path], process.env);
      },
    };
  },
  bring: async (app) => void (await answerOf(["open", "-a", app], process.env)),
};
