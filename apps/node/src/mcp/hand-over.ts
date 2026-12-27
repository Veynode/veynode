import type { Takeover, WebLink } from "@veynode/protocol";

import { madeBy } from "./page-gate";

/**
 * Whether what the person was asked for is done, for the agent to go on by itself: true or false once that is known,
 * and undefined until then. An error is a no for now.
 */
export type Sees = () => Promise<boolean | undefined>;
/** Shows the person what they are to do by hand. Their next prompt says how it went. */
export type HandOver = (takeover: Takeover, sees?: Sees) => void;

const LOOKS_MS = 2_000;

/** Looks again and again until it is known how it went, or nobody asks any more. */
export async function watchFor(sees: Sees, isOpen: () => boolean, everyMs = LOOKS_MS): Promise<boolean | undefined> {
  while (isOpen()) {
    const went = await sees().catch(() => undefined);
    if (went !== undefined) return isOpen() ? went : undefined;
    await Bun.sleep(everyMs);
  }
  return undefined;
}

/** Without what follows the `?`: a sign-in often has there where it leads. */
const placeIn = (url: string): string => {
  if (!URL.canParse(madeBy(url))) return "";
  const { host, pathname } = new URL(madeBy(url));
  return host + pathname;
};
export const isAt = (url: string, part: string): boolean => placeIn(url).includes(part);

/** The page has come to where it is only once that is done, and stays there: a sign-in may lead through many. */
export function arrives(address: () => Promise<string | undefined>, part: string): Sees {
  let before = false;
  return async () => {
    const is = isAt((await address()) ?? "", part);
    const stays = is && before;
    before = is;
    return stays || undefined;
  };
}

/** Veynode is connected with the person's own browser, or they do not want it. */
export function linked(link: () => Promise<WebLink>): Sees {
  return async () => {
    const how = await link();
    return how === "on" ? true : how === "refused" ? false : undefined;
  };
}
