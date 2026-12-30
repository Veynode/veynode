/**
 * What a person does on this computer from another device, which keeps it awake (`Awake.used`). Only that: a page that
 * is left open asks and answers by itself, and would keep it awake for ever.
 */
import type { Method, Params } from "@veynode/protocol";

/** What a terminal answers by itself to a program that asks it, or says of its focus: sequences of ECMA-48. */
// oxlint-disable-next-line no-control-regex
const REPORTS = /^(?:\x1b(?:\[(?:[?>=]?[\d;]*\$?[cnRty]|\?[\d;]*u|[IO])|[\]P_][^\x07\x1b]*(?:\x07|\x1b\\)))+$/;

/** Whether what comes to a terminal was typed. */
export const isTyped = (message: Uint8Array): boolean => !REPORTS.test(Buffer.from(message).toString("latin1"));

const BROWSING = /^(Input\.|Page\.(navigate|reload))/;

/** Whether what a page says of a web tab (`WEB.text`, then JSON) is the person's hand on it. */
export function isBrowsed(message: Uint8Array): boolean {
  if (message[0] !== 0) return false;
  try {
    const said = JSON.parse(Buffer.from(message.subarray(1)).toString());
    const { method, params } = said as { method?: unknown; params?: { byItself?: unknown } };
    // A page that does not answer is asked for again and again while it is shown.
    return typeof method === "string" && BROWSING.test(method) && !params?.byItself;
  } catch {
    return false;
  }
}

/** Of a `Tunnel`'s frame: `[u32 connection][u8 kind][payload]`, where 1 is data. */
const HEAD = 5;
const DATA = 1;
const REQUEST = /^[A-Z]+ \S+ HTTP\/1\.1\r\n/;

/**
 * Whether what comes for a forwarded port asks for a page, as a browser says of it. What a page asks by itself, and what
 * goes over its sockets, does not count. Nor does what is encrypted.
 */
export function isPageAsked(frame: Uint8Array): boolean {
  if (frame.length <= HEAD || frame[4] !== DATA) return false;
  // A request starts with a capital. Most of the rest is told apart by that, without reading it.
  const first = frame[HEAD]!;
  if (first < 65 || first > 90) return false;
  const text = Buffer.from(frame.subarray(HEAD)).toString("latin1");
  return REQUEST.test(text) && /\r\nsec-fetch-mode: *navigate\r\n/i.test(text);
}

/** Requests that only a person's own act leads to. */
const DEEDS = new Set<Method>([
  ...["terminal/create", "terminal/restart", "terminal/install"],
  ...["file/write", "folder/create"],
  ...["disk/rename", "disk/trash", "disk/put_back", "disk/restore", "disk/empty_trash"],
] as Method[]);

/** A page follows what it shows by asking again with the version it has. Without one it has just been opened. */
const LOOKS = new Set<Method>(["file/list", "file/read", "disk/list"]);

/** Whether a request that was answered with `result` was a person's act. */
export function isDeed<M extends Method>(method: M, params: Params<M>, result: unknown): boolean {
  if (DEEDS.has(method)) return true;
  return LOOKS.has(method) && (params as { known?: string }).known === undefined && result !== null;
}
