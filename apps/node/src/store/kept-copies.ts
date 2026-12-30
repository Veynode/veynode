import type { DiskItem, SameName } from "@veynode/protocol";
import { appendFileSync, existsSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";

import { readJson, replaceFile } from "./json-file";

/** What is copied from another computer. `coming`: the folder that it is in until all of it is there. */
export type CopyAbout = {
  id: string;
  from: string;
  paths: string[];
  names: string[];
  to: string;
  same?: SameName | undefined;
  coming: string;
};
/** Where some of a file begins. `isFork`: of its resource fork. */
type Part = { from: number; isFork?: boolean };

const SOON_MS = 1000;
const ABOUT = "copy.json";
const CAME = "came.log";
const hashOf = (bytes: Uint8Array) => Bun.hash.xxHash3(bytes).toString(36);

/**
 * How far one copy is, for the node that runs after this one. The disk may not have what was written just before a
 * computer went off, whatever is said here: so each piece is known by its hash, and is looked at before it counts.
 */
export class KeptCopy {
  readonly #folder: string;
  #items: DiskItem[] | undefined;
  #places = new Map<DiskItem, number>();
  readonly #came = new Map<string, string>();
  /** Those that have their place already, by the names they had, and where that is. */
  readonly made = new Map<string, string>();
  #lines: string[] = [];
  #isAboutWritten: boolean;
  #soon: Timer | undefined;
  #isOver = false;

  /** `isLeft`: a node before this one began it. */
  constructor(
    folder: string,
    readonly about: CopyAbout,
    readonly isLeft = false,
    items?: DiskItem[],
  ) {
    this.#folder = folder;
    if (items) this.#know(items);
    this.#isAboutWritten = isLeft;
    if (isLeft) this.#read();
    else this.#writeSoon();
  }

  /** All that there is to copy, once that is known. */
  get items(): DiskItem[] | undefined {
    return this.#items;
  }

  found(items: DiskItem[]): void {
    this.#know(items);
    this.#isAboutWritten = false;
    this.#writeSoon();
  }

  #know(items: DiskItem[]): void {
    this.#items = items;
    this.#places = new Map(items.map((item, i) => [item, i]));
  }

  has(item: DiskItem, part: Part): boolean {
    return this.#came.has(this.#keyOf(item, part));
  }

  isSame(item: DiskItem, part: Part, bytes: Uint8Array): boolean {
    return this.#came.get(this.#keyOf(item, part)) === hashOf(bytes);
  }

  /** This is written where it belongs. */
  came(item: DiskItem, part: Part, bytes: Uint8Array): void {
    this.#lines.push(`${this.#keyOf(item, part)} ${hashOf(bytes)}`);
    this.#writeSoon();
  }

  /** At once: else it would come a second time, beside the first. */
  settled(name: string, at: string): void {
    this.made.set(name, at);
    this.#lines.push(JSON.stringify([name, at]));
    this.#write();
  }

  /** This node ends, and the next one goes on. */
  leave(): void {
    this.#write();
    this.#isOver = true;
  }

  remove(): void {
    this.#isOver = true;
    clearTimeout(this.#soon);
    rmSync(this.#folder, { recursive: true, force: true });
  }

  #keyOf = (item: DiskItem, { from, isFork }: Part) => `${this.#places.get(item)}${isFork ? "f" : "d"}${from}`;

  /** One that is over before that leaves nothing on the disk. */
  #writeSoon(): void {
    if (!this.#isOver) this.#soon ??= setTimeout(() => this.#write(), SOON_MS).unref();
  }

  #write(): void {
    clearTimeout(this.#soon);
    this.#soon = undefined;
    if (this.#isOver) return;
    try {
      if (!this.#isAboutWritten)
        replaceFile(join(this.#folder, ABOUT), JSON.stringify({ about: this.about, items: this.#items }));
      this.#isAboutWritten = true;
      if (this.#lines.length > 0) appendFileSync(join(this.#folder, CAME), `${this.#lines.join("\n")}\n`);
      this.#lines = [];
    } catch (error) {
      // The copy itself goes on, and what comes next tries it again.
      console.warn("How far a copy is cannot be written:", error);
    }
  }

  #read(): void {
    const file = join(this.#folder, CAME);
    if (!existsSync(file)) return;
    for (const line of readFileSync(file, "utf8").split("\n"))
      if (line.startsWith("["))
        try {
          const [name, at] = JSON.parse(line) as [string, string];
          this.made.set(name, at);
        } catch {
          // It was cut short.
        }
      else {
        const [key, hash] = line.split(" ");
        if (key && hash) this.#came.set(key, hash);
      }
    // The last line may have no end.
    appendFileSync(file, "\n");
  }
}

/** The copies from other computers that are not over, each in a folder of its own in `copies`. */
export class KeptCopies {
  readonly #folder: string;

  constructor(home: string) {
    this.#folder = join(home, "copies");
  }

  begin(about: CopyAbout): KeptCopy {
    return new KeptCopy(join(this.#folder, crypto.randomUUID()), about);
  }

  /** Those that a node before this one has left. */
  left(): KeptCopy[] {
    if (!existsSync(this.#folder)) return [];
    return readdirSync(this.#folder).flatMap((name) => {
      const folder = join(this.#folder, name);
      try {
        const kept = readJson<{ about: CopyAbout; items?: DiskItem[] }>(join(folder, ABOUT));
        if (kept) return [new KeptCopy(folder, kept.about, true, kept.items)];
        rmSync(folder, { recursive: true, force: true });
      } catch (error) {
        console.warn(`${folder} cannot be read:`, error);
      }
      return [];
    });
  }
}
