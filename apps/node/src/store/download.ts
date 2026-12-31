import { closeSync, ftruncateSync, openSync, writeSync } from "node:fs";
import { getCACertificates } from "node:tls";

/** It comes to its end however slowly, but not when nothing has come for so long. */
const SILENT_MS = 30_000;
/** So long it waits before it asks for the rest, each time that nothing new has come. After the last it gives up. */
const AGAIN_MS = [1000, 3000, 10_000];
/** With another place to get it from, this much has to be here after that time: in some countries GitHub only trickles. */
const START = { ms: 10_000, bytes: 3_000_000 };

/** An address without the name and the password in it, to be shown. */
export function withoutLogin(address: URL): URL {
  const url = new URL(address);
  url.username = url.password = "";
  return url;
}

/** Asks for what is at an address. It may have a name and a password in it, as that of a mirror. */
export function answerFrom(
  url: URL,
  how: { method?: string; signal: AbortSignal; headers?: Record<string, string> },
): Promise<Response> {
  // Also the certificates of the computer: a company that looks into all that comes in signs it with its own.
  const tls = { ca: [...getCACertificates("default"), ...getCACertificates("system")] };
  // `fetch` leaves them out without a word.
  const login = [url.username, url.password].map(decodeURIComponent).join(":");
  const headers = {
    ...how.headers,
    ...(login !== ":" && { authorization: `Basic ${Buffer.from(login).toString("base64")}` }),
  };
  return fetch(withoutLogin(url), { ...how, headers, tls });
}

type Part = { part: Uint8Array; size: number | undefined; at: number };

/**
 * What is at an address from that byte on, part after part as it comes. `at`: where a part belongs, which is 0 again
 * for a server that does not give a rest. `size`: of all of it, where that is known.
 */
async function* partsFrom(url: URL, from: number, start?: typeof START): AsyncGenerator<Part> {
  const stuck = new AbortController();
  let length = 0;
  const first =
    start && setTimeout(() => length < start.bytes && stuck.abort(new Error("it came too slowly")), start.ms);
  const watch = setTimeout(() => stuck.abort(new Error("nothing came any more")), SILENT_MS);
  try {
    // Packed on the way, it would be counted in other bytes than are asked for.
    const headers = from > 0 ? { range: `bytes=${from}-`, "accept-encoding": "identity" } : undefined;
    const response = await answerFrom(url, { signal: stuck.signal, ...(headers && { headers }) });
    if (!response.ok) throw new Error(`the answer was ${response.status}`);
    const range = /^bytes (\d+)-\d+\/(\d+)$/.exec(response.headers.get("content-range") ?? "");
    const isRest = response.status === 206 && Number(range?.[1]) === from;
    if (response.status === 206 && !isRest) throw new Error("the answer was another part than was asked for");
    // Of what is packed on the way, this length is not that of what comes out here.
    const isPacked = (response.headers.get("content-encoding") ?? "identity") !== "identity";
    const said = isRest ? range![2] : isPacked ? undefined : response.headers.get("content-length");
    const size = Number(said) || undefined;
    let at = isRest ? from : 0;
    for await (const part of response.body!) {
      length += part.length;
      yield { part, size, at };
      at += part.length;
      watch.refresh();
    }
  } finally {
    clearTimeout(watch);
    clearTimeout(first);
  }
}

/**
 * The same, and where the line breaks off in the middle, the rest is asked for. Not with `start`: then there is another
 * place to get it from, which is better than to go on with this one.
 */
async function* partsAt(url: URL, start?: typeof START, waits = AGAIN_MS): AsyncGenerator<Part> {
  let here = 0;
  let most = 0;
  for (let failed = 0; ;) {
    try {
      let size: number | undefined;
      for await (const one of partsFrom(url, here, start)) {
        yield one;
        ({ size } = one);
        here = one.at + one.part.length;
        // Only what is new counts, or a server that begins anew each time would be asked for ever.
        if (here > most) [most, failed] = [here, 0];
      }
      if (size === undefined || here >= size) return;
      throw new Error("it ended too early");
    } catch (error) {
      // Nothing at all: the address or the line is no good, and who asked hears of it at once.
      if (start || here === 0 || failed >= waits.length) throw error;
      await Bun.sleep(waits[failed++]!);
    }
  }
}

/** What is at an address, whole. */
export async function bytesAt(url: URL): Promise<Uint8Array> {
  const parts: Uint8Array[] = [];
  for await (const { part, at } of partsAt(url)) {
    // It begins anew.
    if (at === 0) parts.length = 0;
    parts.push(part);
  }
  return Buffer.concat(parts);
}

/**
 * Puts what is at an address into a file, as it comes. It answers with its hash. `known`: its size, if it is not said.
 * `start`: it fails when less than that has come by then.
 */
export async function fileAt(
  url: URL,
  file: string,
  algorithm: "sha256" | "sha512",
  onShare: (share: number) => void = () => {},
  known?: number,
  start?: typeof START,
  waits?: number[],
): Promise<Buffer> {
  let hasher = new Bun.CryptoHasher(algorithm);
  const output = openSync(file, "w");
  let length = 0;
  try {
    for await (const { part, size = known, at: place } of partsAt(url, start, waits)) {
      // It begins anew.
      if (place < length) {
        hasher = new Bun.CryptoHasher(algorithm);
        ftruncateSync(output, 0);
        length = 0;
      }
      hasher.update(part);
      // All of it: a disk may take less than it was given. At its place: a file that was cut goes on at its old end.
      for (let at = 0; at < part.length;) at += writeSync(output, part, at, part.length - at, length + at);
      length += part.length;
      if (size !== undefined) onShare(Math.min(1, length / size));
    }
  } finally {
    closeSync(output);
  }
  return hasher.digest();
}

/** The same from the first of these places that has the right file, and is not too slow while there is another. */
export async function fileFrom(
  urls: URL[],
  file: string,
  { sha256, bytes }: { sha256: string; bytes: number },
  onShare?: (share: number) => void,
  start = START,
): Promise<void> {
  const [url, ...others] = urls;
  if (!url) throw new Error("there is no place to get it from");
  try {
    const hash = await fileAt(url, file, "sha256", onShare, bytes, others.length > 0 ? start : undefined);
    if (hash.toString("hex") !== sha256) throw new Error("this is not what was published");
  } catch (error) {
    if (others.length === 0) throw error;
    console.warn(`${withoutLogin(url).host}: ${(error as Error).message}. Trying ${others[0]!.host}`);
    await fileFrom(others, file, { sha256, bytes }, onShare, start);
  }
}
