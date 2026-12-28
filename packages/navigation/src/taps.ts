/** On `<html>` once taps on the status bar are listened for. Until then the window is just held in its place. */
export const TAPS = "data-stack-taps";

/** Has a tap on the status bar bring the page to its top (status-bar.ts). In a script of its own: only iPhones need it. */
export function listenForTaps(view: HTMLElement): () => void {
  let stop: (() => void) | undefined;
  let isOver = false;
  import("./status-bar").then(
    ({ followTaps }) => {
      if (!isOver) stop = followTaps(view);
    },
    () => {}, // no network: without it only the tap does nothing
  );
  return () => {
    isOver = true;
    stop?.();
  };
}
