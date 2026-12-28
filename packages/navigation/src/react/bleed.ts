import { type RefObject, useLayoutEffect, useState, useSyncExternalStore } from "react";
import { type Bleed, type BrowserInfo, getBleed, NO_BLEED, subscribeBleed } from "@veynode/keyboard/window";
import { likelyBleed, runUnderBars } from "../bleed";
import { listenForTaps } from "../taps";

/** How far pages run past the window (`--stack-bleed-top` and `-bottom`), in px. */
export function useBleed(): Bleed {
  return useSyncExternalStore(subscribeBleed, getBleed, () => NO_BLEED);
}

/** Runs this view under the browser's bars where it can, and says how far. */
export function useRunUnderBars(view: RefObject<HTMLElement | null>, enabled: boolean): Bleed {
  const [likely] = useState(() => (enabled ? likelyBleed() : NO_BLEED));
  const [on, setOn] = useState<boolean>(); // undefined: not looked yet
  const bleed = useBleed();
  useLayoutEffect(() => {
    const stop = enabled && view.current ? runUnderBars(view.current) : undefined;
    setOn(stop !== undefined);
    return stop;
  }, [enabled, view]);
  // An app on the home screen: there is no bar to run under, but a status bar to tap.
  useLayoutEffect(
    () => (view.current && (navigator as BrowserInfo).standalone ? listenForTaps(view.current) : undefined),
    [view],
  );
  if (on === undefined) return likely;
  return on ? bleed : NO_BLEED;
}
