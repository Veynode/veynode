import { type DiskItem, type FileWanted, type GivenItem, MOST_PIECE } from "@veynode/protocol";

import type { Source } from "./copying";
import { Refused } from "./others";

/** A phone that is locked, or a page behind others, may come back. One that was closed does not. */
const PATIENCE_MS = 3600_000;
const GONE = "The page that these files came from is gone";
/** Before the bytes: which piece, and whether they are that or the words of why not. */
const HEAD = 5;

/**
 * Files that a page has and no computer of the account, such as those that were dragged into it. They are asked for piece
 * by piece, so none of them is whole in the memory of either.
 */
export class Given implements Source {
  readonly #items: DiskItem[];
  readonly #waiting = new Map<number, { resolve: (bytes: Uint8Array) => void; reject: (error: Error) => void }>();
  #ask: ((want: FileWanted) => void) | undefined;
  #last = 0;
  /** What the person types there goes out behind these, on the same line. */
  readonly most = 2 * MOST_PIECE;
  readonly patience = PATIENCE_MS;

  constructor(items: GivenItem[]) {
    this.#items = items.map(({ path, folder, bytes, changed }) => {
      const known = { path, version: "", changed };
      return folder
        ? { ...known, is: "folder", bytes: 0, mode: 0o755 }
        : { ...known, is: "file", bytes: bytes ?? 0, mode: 0o644 };
    });
  }

  /** The page is there, or there again. What it answers comes to `hear`, until it is `lost`. */
  connect(ask: (want: FileWanted) => void): { hear: (payload: Uint8Array) => void; lost: () => void } {
    this.#lose();
    this.#ask = ask;
    return { hear: (payload) => this.#hear(payload), lost: () => this.#ask === ask && this.#lose() };
  }

  walk = async (paths: string[]) => {
    const tops = new Set(paths);
    return { items: this.#items.filter(({ path }) => tops.has(path.split("/")[0]!)), left: 0 };
  };

  piece: Source["piece"] = async ({ path, from, bytes }) => {
    if (!this.#ask) throw new Error(GONE);
    const id = ++this.#last;
    const { promise, resolve, reject } = Promise.withResolvers<Uint8Array>();
    this.#waiting.set(id, { resolve, reject });
    this.#ask({ id, path, from, bytes });
    return await promise;
  };

  #hear(payload: Uint8Array): void {
    if (payload.length < HEAD) return;
    const id = new DataView(payload.buffer, payload.byteOffset).getUint32(0);
    const one = this.#waiting.get(id);
    this.#waiting.delete(id);
    // It is written once this message is gone.
    const rest = payload.slice(HEAD);
    if (payload[4] === 1) one?.resolve(rest);
    else one?.reject(new Refused(new TextDecoder().decode(rest)));
  }

  #lose(): void {
    this.#ask = undefined;
    for (const { reject } of this.#waiting.values()) reject(new Error(GONE));
    this.#waiting.clear();
  }
}
