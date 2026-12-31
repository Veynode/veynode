import type { DiskCopy, DiskEntry, FileContent, Trashed } from "@veynode/protocol";
import { folded, wordsIn } from "@veynode/protocol/search";

/** The files of the made-up computers. What the visitor does with them is done, until the page is loaded anew. */

/** What is in the documents of each computer. */
export const DOCUMENTS: Record<string, [name: string, kilobytes: number, hoursAgo: number][]> = {
  mac: [
    ["Budget 2026.xlsx", 48, 30],
    ["Contract.pdf", 312, 52],
    ["Harbour photos.zip", 48_200, 74],
    ["Interview notes.docx", 86, 98],
    ["Invoice 0412.pdf", 140, 122],
    ["Readings.csv", 912, 3],
    ["Tide chart.png", 1_840, 27],
    ["Trip to Lofoten.md", 6, 5],
  ],
  linux: [
    ["backup.tar.gz", 182_000, 9],
    ["Floor plan.pdf", 1_260, 47],
    ["Reef survey.zip", 24_600, 121],
    ["server notes.md", 4, 28],
    ["stations.csv", 760, 6],
    ["Weather map.png", 2_100, 31],
  ],
  mini: [
    ["Coast at dawn.jpg", 6_300, 51],
    ["Interview.mov", 640_000, 20],
    ["Logo.png", 220, 46],
    ["Podcast 12.mp3", 38_400, 95],
    ["Recipes.md", 9, 76],
    ["Slides.pdf", 5_400, 70],
  ],
};

/** On the desktop of the computer that the page about files has around the app. */
export const DESKTOP: [name: string, kilobytes: number, hoursAgo: number][] = [
  ["Harbour.jpg", 1_900, 4],
  ["Invoice 0419.pdf", 160, 26],
  ["Ideas.md", 3, 2],
];

/** `text`: what is in it, where that can be read. */
type Entry = Omit<DiskEntry, "bytes"> & { bytes?: number; text?: () => string };
/** By their paths. */
type Entries = [path: string, entry: Entry][];
type Same = "both" | "replace" | "skip";

const nameOf = (path: string) => path.slice(path.lastIndexOf("/") + 1);
const parentOf = (path: string) => path.slice(0, path.lastIndexOf("/"));
const isWithin = (path: string, folder: string) => path === folder || path.startsWith(`${folder}/`);
const bytesOf = ({ bytes, text }: Entry) => text?.().length ?? bytes ?? 0;
const sum = (all: Entries) => all.reduce((bytes, [, entry]) => bytes + bytesOf(entry), 0);

const TOLD_MS = 200;
/** As over a fast line, and never so long that nobody waits for it. */
const takesMs = (bytes: number) => Math.min(4000, 800 + bytes / 2e5);

export class Disk {
  readonly #all = new Map<string, Entry>();
  readonly #trash = new Map<string, { id: string; entries: Entries }>();
  readonly #copies = new Map<string, DiskCopy>();
  /** Who waits for another version than the one they know. */
  #waiting: (() => void)[] = [];
  #watching: (() => void)[] = [];
  #version = 1;
  /** Where what came last is. */
  arrived: string[] = [];

  constructor(
    readonly home: string,
    readonly tell: (copies: DiskCopy[]) => void,
  ) {
    this.#all.set(home, { name: nameOf(home), folder: true, changed: Date.now() });
  }

  /** With the folders that lead there. */
  add(folder: string, entry: Entry): void {
    if (!this.#all.has(folder))
      this.add(parentOf(folder), { name: nameOf(folder), folder: true, changed: entry.changed });
    this.#all.set(`${folder}/${entry.name}`, entry);
  }

  at(path: string): Entry {
    const one = this.#all.get(path);
    if (!one) throw new Error("This is not there any more");
    return one;
  }

  /** What is there and in it. */
  within(path: string): Entries {
    this.at(path);
    return [...this.#all].filter(([one]) => isWithin(one, path));
  }

  /** What is in a folder, and nothing where there is none. */
  in(path: string): DiskEntry[] {
    return [...this.#all].flatMap(([one, entry]): DiskEntry[] => {
      if (parentOf(one) !== path || one === this.home) return [];
      const { name, folder, changed } = entry;
      return [{ name, ...(folder && { folder }), bytes: bytesOf(entry), changed }];
    });
  }

  watch(tell: () => void): void {
    this.#watching.push(tell);
  }

  async list(path: string, known: string | undefined) {
    if (known === String(this.#version)) await new Promise<void>((over) => this.#waiting.push(over));
    if (!this.#all.get(path)?.folder) throw new Error("This folder is not in the example");
    const parent = path === this.home ? null : parentOf(path);
    return { version: String(this.#version), path, parent, entries: this.in(path) };
  }

  look(path: string): FileContent {
    const entry = this.#all.get(path);
    const version = String(entry?.changed ?? 0);
    if (!entry) return { kind: "missing", version };
    if (entry.text) return { kind: "text", version, text: entry.text(), cut: false };
    return { kind: "other", version, why: "format", bytes: bytesOf(entry) };
  }

  find(text: string) {
    const words = wordsIn(folded(text));
    const found = [...this.#all].filter(([, { name }]) => words.every((word) => folded(name).includes(word)));
    return { found: found.map(([path, { folder }]) => ({ path, ...(folder && { folder }) })), more: false };
  }

  /** Whoever looks at it hears that it is different: also to be called after `add`. */
  told(): void {
    this.#version++;
    for (const over of this.#waiting.splice(0)) over();
    for (const tell of this.#watching) tell();
  }

  #free(folder: string, name: string): string {
    if (!this.#all.has(`${folder}/${name}`)) return name;
    const [, stem, ending] = /^(.+?)(\.[^.]*)?$/.exec(name)!;
    for (let i = 2; ; i++) {
      const next = `${stem} ${i}${ending ?? ""}`;
      if (!this.#all.has(`${folder}/${next}`)) return next;
    }
  }

  /** Those that have to be asked about first. */
  #same(paths: string[], folder: string, same: Same | undefined): string[] {
    if (!this.#all.get(folder)?.folder) throw new Error("This folder is gone");
    return same ? [] : paths.map(nameOf).filter((name) => this.#all.has(`${folder}/${name}`));
  }

  /** Answers with where they are now. */
  #put(id: string, all: Entries[], folder: string, same: Same | undefined): Pick<DiskCopy, "made" | "replaced"> {
    let replaced = false as boolean;
    const made = all.flatMap((entries) => {
      const [from, { name }] = entries[0]!;
      const isThere = this.#all.has(`${folder}/${name}`);
      if (isThere && same === "skip") return [];
      if (isThere && same === "replace") {
        this.trash(id, [`${folder}/${name}`]);
        replaced = true;
      }
      const to = `${folder}/${this.#free(folder, name)}`;
      for (const [path, entry] of entries)
        this.#all.set(to + path.slice(from.length), path === from ? { ...entry, name: nameOf(to) } : entry);
      return [to];
    });
    this.arrived = made;
    this.told();
    return { made, ...(replaced && { replaced: { canReturn: true } }) };
  }

  /** `all`: each with what is in it. */
  copy(id: string, all: Entries[], folder: string, same: Same | undefined): { same: string[] } {
    if (this.#copies.has(id)) return { same: [] };
    const paths = all.map((entries) => entries[0]![0]);
    const there = this.#same(paths, folder, same);
    if (there.length > 0) return { same: there };
    const bytes = all.reduce((of, entries) => of + sum(entries), 0);
    const isFolder = all.length === 1 && all[0]![0]![1].folder;
    const names = paths.map(nameOf);
    const told = (change: Partial<DiskCopy>) => {
      this.#copies.set(id, { ...this.#copies.get(id)!, ...change });
      this.tell([...this.#copies.values()]);
    };
    this.#copies.set(id, {
      id,
      to: folder,
      names,
      ...(isFolder && { folder: true }),
      bytes,
      done: 0,
      is: "going",
      made: [],
    });
    told({});
    const began = performance.now();
    const timer = setInterval(() => {
      if (this.#copies.get(id)!.is !== "going") return clearInterval(timer);
      const part = (performance.now() - began) / takesMs(bytes);
      if (part < 1) return told({ done: Math.round(bytes * part) });
      clearInterval(timer);
      try {
        told({ is: "done", done: bytes, ...this.#put(id, all, folder, same) });
      } catch (error) {
        told({ is: "failed", why: (error as Error).message });
      }
    }, TOLD_MS);
    return { same: [] };
  }

  stop(id: string): void {
    const one = this.#copies.get(id);
    if (one?.is !== "going") return;
    this.#copies.set(id, { ...one, is: "stopped" });
    this.tell([...this.#copies.values()]);
  }

  move(id: string, all: string[], to: string, same: Same | undefined) {
    // What is in the folder already is where it should be.
    const paths = all.filter((path) => parentOf(path) !== to);
    if (paths.length === 0) return { same: [], made: [] };
    const there = this.#same(paths, to, same);
    if (there.length > 0) return { same: there, made: [] };
    if (paths.some((path) => isWithin(to, path))) throw new Error("A folder cannot go into itself");
    const moved = paths.map((path) => this.within(path));
    // What is skipped stays where it is.
    const goes = moved.filter((entries) => same !== "skip" || !this.#all.has(`${to}/${entries[0]![1].name}`));
    for (const [path] of goes.flat()) this.#all.delete(path);
    return { same: [], ...this.#put(id, goes, to, same) };
  }

  rename(path: string, name: string): string {
    const next = `${parentOf(path)}/${name}`;
    if (this.#all.has(next)) throw new Error(`${name} is there already`);
    const entries = this.within(path);
    for (const [one] of entries) this.#all.delete(one);
    for (const [one, entry] of entries)
      this.#all.set(next + one.slice(path.length), one === path ? { ...entry, name } : entry);
    this.told();
    return next;
  }

  create(folder: string, name: string): string {
    const path = `${folder}/${name}`;
    if (this.#all.has(path)) throw new Error(`${name} is there already`);
    this.add(folder, { name, folder: true, changed: Date.now() });
    this.told();
    return path;
  }

  trash(id: string, paths: string[]): { canReturn: true } {
    for (const path of paths) {
      if (!this.#all.has(path)) continue;
      const entries = this.within(path);
      for (const [one] of entries) this.#all.delete(one);
      this.#trash.set(`${id}:${path}`, { id, entries });
    }
    this.told();
    return { canReturn: true };
  }

  trashed(): { items: Trashed[] } {
    const items = [...this.#trash].map(([at, { entries }]): Trashed => {
      const [path, { name, folder }] = entries[0]!;
      const more = folder ? { folder } : { bytes: sum(entries) };
      return { at, name, from: parentOf(path), deleted: Date.now(), ...more };
    });
    return { items: items.toReversed() };
  }

  /** From the Trash to where it was. */
  putBack(wanted: (at: string, id: string) => boolean): void {
    for (const [at, { id, entries }] of this.#trash) {
      if (!wanted(at, id)) continue;
      if (this.#all.has(entries[0]![0])) throw new Error(`${entries[0]![1].name} is there again by now`);
      for (const [path, entry] of entries) this.#all.set(path, entry);
      this.#trash.delete(at);
    }
    this.told();
  }

  emptyTrash(): void {
    this.#trash.clear();
  }
}

/** Files that only the page has: their names and sizes, and their contents stay where they are. */
type Given = { items: { path: string; folder?: true; bytes?: number; changed: number }[] };
/** `from`: the key of a computer, or what the visitor has dragged into the page from their own. */
export function entriesOf(diskOf: (key: string) => Disk, from: string | Given, paths: string[]): Entries[] {
  if (typeof from === "string") return paths.map((path) => diskOf(from).within(path));
  return paths.map((top) =>
    from.items
      .filter(({ path }) => isWithin(path, top))
      .toSorted((a, b) => a.path.length - b.path.length)
      .map(({ path, ...entry }) => [path, { ...entry, name: nameOf(path) }]),
  );
}

/** What the node answers about them. `diskOf`: that of a computer, by its key. */
export function diskMethods(
  diskOf: (key: string) => Disk,
  refuse: (why?: string) => never,
): Record<string, (params: any, pc: { key: string }) => unknown> {
  return {
    "disk/list": ({ path, known }, pc) => diskOf(pc.key).list(path, known),
    "disk/look": ({ path }, pc) => diskOf(pc.key).look(path),
    "disk/find": ({ text }, pc) => diskOf(pc.key).find(text),
    "disk/apps": () => [],
    "disk/about": ({ path }, pc) => {
      const disk = diskOf(pc.key);
      const { folder, changed } = disk.at(path);
      const all = disk.within(path);
      return { path, ...(folder && { folder }), bytes: sum(all), items: all.length - 1, created: changed, changed };
    },
    "disk/copy": ({ id, from, paths, to, same }, pc) =>
      "folder" in to
        ? diskOf(pc.key).copy(id, entriesOf(diskOf, from ?? pc.key, paths), to.folder, same)
        : refuse("There is no agent for it in the example"),
    "disk/stop": ({ id }, pc) => diskOf(pc.key).stop(id),
    "disk/move": ({ id, paths, to, same }, pc) => diskOf(pc.key).move(id, paths, to, same),
    "disk/rename": ({ path, name }, pc) => diskOf(pc.key).rename(path, name),
    "folder/create": ({ path, name }, pc) => diskOf(pc.key).create(path, name),
    "disk/trash": ({ id, paths }, pc) => diskOf(pc.key).trash(id, paths),
    "disk/put_back": ({ id }, pc) => diskOf(pc.key).putBack((_at, of) => of === id),
    "disk/trashed": (_, pc) => diskOf(pc.key).trashed(),
    "disk/restore": ({ at }, pc) => diskOf(pc.key).putBack((one) => at.includes(one)),
    "disk/empty_trash": (_, pc) => diskOf(pc.key).emptyTrash(),
  };
}
