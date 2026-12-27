import { isLocalAddress } from "@veynode/protocol";

import { plainText } from "./plain-text";

export type SignInPage = { url: string; code?: string | undefined };

/** What is further up belongs to something that is over. */
const LAST_LINES = 40;
/** A code stands so close to its page. */
const CODE_LINES = 6;
/** Whoever fills the width leaves so much at the edge. */
const EDGE = 2;

const ADDRESS = /https:\/\/[^\s<>"'`\\^{}|]+/g;
/** At the end of an address it belongs to the sentence. */
const AFTER = /[.,;:!?)\]]+$/;
const WORDS =
  /(?:^|[/._-])(?:oauth2?|authorize|auth|cli-?auth|confirm_auth|log-?in|sign-?in|sso|device|device-?login|activate)(?=$|[/._-])/i;
const TO_READ = /^(?:docs?|help|support|developers?|blog)\.|\/(?:docs?|help|blog)\//i;
/** After the word, as in "one-time code: ABCD-1234", also some lines below it. */
const CODE =
  /\bcode\b[^A-Z0-9]{1,4}(?:[a-z][^A-Z0-9]{0,80})?(?<![\w-])([A-Z0-9]{3,6}-[A-Z0-9]{3,6}|[A-Z0-9]{6,10})(?![\w-])/g;

const isSignIn = (url: string): boolean => {
  if (!URL.canParse(url) || isLocalAddress(url)) return false;
  const { hostname, pathname } = new URL(url);
  return !TO_READ.test(hostname + pathname) && WORDS.test(hostname + pathname);
};

/**
 * The page on which a program in a terminal wants the person to sign in, by what it printed last: nearly all write the
 * address down, also when they open it themselves. `cols`: a full-screen program breaks a long address at the edge.
 */
export function signInPageIn(output: string, cols: number): SignInPage | undefined {
  const lines = plainText(output).lines.slice(-LAST_LINES);
  for (let at = lines.length - 1; at >= 0; at--) {
    let line = lines[at]!;
    let end = at;
    while (/https:\/\/\S+$/.test(line) && lines[end]!.length >= cols - EDGE && /^\S+$/.test(lines[end + 1] ?? ""))
      line += lines[++end]!;
    const url = (line.match(ADDRESS) ?? []).map((one) => one.replace(AFTER, "")).findLast(isSignIn);
    if (url === undefined) continue;
    const around = lines
      .slice(Math.max(0, at - CODE_LINES), at)
      .concat(line, lines.slice(end + 1, end + 1 + CODE_LINES));
    const code = [...around.join("\n").replace(ADDRESS, "").matchAll(CODE)].at(-1)?.[1];
    return { url, ...(code !== undefined && { code }) };
  }
  return undefined;
}
