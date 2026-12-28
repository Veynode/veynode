import { frontApp, pathOfApp } from "../bench/last-input";
import { answerOf } from "../programs";

/** A browser comes to the front with the page, however one asks it, and is there long before this. */
const COMES_MS = 1_500;
const LOOK_MS = 20;

/** Opens a page in a browser of a Mac, and gives the person back the app they were in. */
export async function openBehind(app: string, url: string, signal: AbortSignal): Promise<void> {
  const before = await frontApp();
  const path = await pathOfApp(before);
  signal.throwIfAborted();
  const opening = Bun.spawn(["open", "-g", "-a", app, url], { stdout: "ignore", stderr: "pipe", signal });
  const why = (await new Response(opening.stderr).text()).trim();
  if (why !== "") throw new Error(`${app} did not open it: ${why}`);
  if (before === "" || path === undefined) return;
  for (const until = Date.now() + COMES_MS; Date.now() < until; await Bun.sleep(LOOK_MS)) {
    if ((await frontApp()) === before) continue;
    await answerOf(["open", "-a", path], process.env);
    return;
  }
}
