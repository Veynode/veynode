/** What is in a folder of a computer, wherever it is on the disk. `bytes` of a folder is not known. */
export type DiskEntry = {
  name: string;
  folder?: true | undefined;
  /** 0 for a folder. */
  bytes: number;
  /** When it was changed last. */
  changed: number;
  /** The system or its name says that it is not shown without being asked for. */
  hidden?: true | undefined;
  /** It is only in the cloud so far, and comes as soon as somebody reads it. */
  away?: true | undefined;
};

/** `path` and `parent` have `/` on every system. `more`: these are not all. `isKept`: as in `Folder`. */
export type DiskFolder = {
  version: string;
  path: string;
  /** Null: there is nothing above it. */
  parent: string | null;
  entries: DiskEntry[];
  /** So many bytes there still are on its disk. It is told with a new version, and is none by itself. */
  free?: number | undefined;
  more?: true | undefined;
  isKept?: true | undefined;
};

/** Where a person looks first. `disks`: those beside the one that the system is on, such as what is plugged in. */
export type DiskPlaces = {
  version: string;
  home: string;
  places: { name: string; path: string }[];
  disks: { name: string; path: string }[];
  /** The folder the person's Trash is, where the system has one that can be shown as it is. Not on Windows. */
  trash?: string | undefined;
};

/** An app of a computer that opens a file. `id` is what `disk/open` takes. */
export type DiskApp = { id: string; name: string; isDefault?: true | undefined };

/** Whether `disk/extract` can unpack a file by this name. */
export const isArchive = (name: string): boolean => /\.(zip|tar|tgz|tar\.(gz|bz2|xz))$/i.test(name);

/** Something is in the Trash. `canReturn`: `disk/put_back` can bring it back from there. */
export type InTrash = { canReturn: boolean };

/** Something in the Trash of a computer. `at`: where it is in there, by which it is asked for. */
export type Trashed = {
  at: string;
  name: string;
  /** The folder it was in. Undefined: the system did not keep that, and it cannot be put back from here. */
  from?: string | undefined;
  /** When it went there, in ms. */
  deleted: number;
  /** Of a file only: what is in a folder is not counted. */
  bytes?: number | undefined;
  folder?: true | undefined;
};
/**
 * The newest first, and whether there is `more` than is told. `closed`: macOS shows the Trash only with Full Disk
 * Access.
 */
export type TrashCan = { items: Trashed[]; more?: true | undefined; closed?: true | undefined };

/**
 * The best of what was found, and whether there is `more` with these words. `goesOn`: the disk is still read, and asked
 * `again` there may be others. `cut`: that has ended before all of it was seen.
 */
export type DiskFound = {
  found: { path: string; folder?: true | undefined }[];
  more: boolean;
  goesOn?: true | undefined;
  cut?: true | undefined;
};

/** `bytes`: with all that is in it, and `items` how many files that are; `more`: at least so many. */
export type DiskAbout = {
  path: string;
  folder?: true | undefined;
  /** Where it leads, if it is a link. */
  link?: string | undefined;
  bytes: number;
  items: number;
  more?: true | undefined;
  /** 0 where the disk does not know. */
  created: number;
  changed: number;
};

/** Of what is to be copied: `path` from the folder it is in, with `/`. `link`: where it leads, and nothing more of it. */
export type DiskItem = {
  path: string;
  bytes: number;
  version: string;
  mode: number;
  changed: number;
  /** What a Mac keeps beside it, such as its tags: attributes by their names, in base64. */
  extra?: Record<string, string> | undefined;
  /** So many bytes its resource fork has, with the icon somebody gave it. */
  fork?: number | undefined;
} & ({ is: "file" } | { is: "folder" } | { is: "link"; link: string });

/** `left`: so many that are no file, folder or link were left out. */
export type DiskTree = { items: DiskItem[]; left: number };

/** Of what a page gives: `path` as in `DiskItem`. */
export type GivenItem = { path: string; folder?: true | undefined; bytes?: number | undefined; changed: number };
/** So many of them at the most. */
export const MOST_GIVEN = 50_000;
/** Some of one of them. The page answers on its channel with `[u32 id][u8 1][bytes]`, or with 0 and why it cannot. */
export type FileWanted = { id: number; path: string; from: number; bytes: number };

/** What the person does with one of the same name that is there already. */
export const SAME_NAMES = ["both", "replace", "skip"] as const;
export type SameName = (typeof SAME_NAMES)[number];

/** Files on their way to this computer, or from one of its folders to another. */
export type DiskCopy = {
  /** The page gave it. */
  id: string;
  /** The folder they come to. */
  to: string;
  /** Of what was asked for, not of all that is in it. */
  names: string[];
  /** To another disk of this computer: each goes from its old place once it is here. */
  moves?: true | undefined;
  /** It is one folder. */
  folder?: true | undefined;
  /** While it is still looked what there is: of so many files and folders it is known. */
  found?: number | undefined;
  bytes: number;
  done: number;
  is: "going" | "waiting" | "done" | "failed" | "stopped";
  /** Where they are now, once they are there. */
  made: string[];
  /** What was there by the same name is in the Trash. */
  replaced?: InTrash | undefined;
  why?: string | undefined;
};
