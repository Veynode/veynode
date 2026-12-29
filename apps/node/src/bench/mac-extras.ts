import type { DiskItem } from "@veynode/protocol";
import { dlopen, FFIType } from "bun:ffi";

export type Extras = Pick<DiskItem, "extra" | "fork">;

const TAGS = "com.apple.metadata:_kMDItemUserTags";
/** What a file takes along to another computer: its tags, its look in the Finder, and that it came from the web. */
const TRAVELS = new Set([TAGS, "com.apple.FinderInfo", "com.apple.quarantine"]);
const MOST_TRAVELS = 64 * 1024;
const FORK = "com.apple.ResourceFork";
/** The system writes it itself, and lets nobody else. */
const PROVENANCE = "com.apple.provenance";
/** Of a link itself, and not of what it leads to. */
const NOFOLLOW = 1;

const { ptr, i32, i64_fast, u32, u64 } = FFIType;
function open() {
  if (process.platform !== "darwin") return undefined;
  try {
    return dlopen("/usr/lib/libSystem.B.dylib", {
      listxattr: { args: [ptr, ptr, u64, i32], returns: i64_fast },
      getxattr: { args: [ptr, ptr, ptr, u64, u32, i32], returns: i64_fast },
      getattrlist: { args: [ptr, ptr, ptr, u64, u32], returns: i32 },
      lchflags: { args: [ptr, u32], returns: i32 },
      setxattr: { args: [ptr, ptr, ptr, u64, u32, i32], returns: i32 },
    }).symbols;
  } catch {
    return undefined;
  }
}
let opened: ReturnType<typeof open> | null = null;
const system = () => (opened === null ? (opened = open()) : opened);

const text = (value: string) => Buffer.from(`${value}\0`);
/** Asks how large it is, and then for all of it. Undefined: there is none. */
function whole(read: (into: Buffer | null, size: number) => number | bigint): Buffer | undefined {
  const size = Number(read(null, 0));
  if (size <= 0) return undefined;
  const into = Buffer.alloc(size);
  const got = Number(read(into, size));
  return got > 0 ? into.subarray(0, got) : undefined;
}

/** What a Mac keeps beside a file or folder. `isHere`: for a place on this computer, which gets all of it. */
export function extrasOf(path: string, isHere: boolean): Extras {
  const mac = system();
  if (!mac) return {};
  const at = text(path);
  const names = whole((into, size) => mac.listxattr(at, into, size, NOFOLLOW));
  if (!names) return {};
  const extras: Extras = {};
  for (const name of names.toString().split("\0")) {
    const called = text(name);
    if (name === FORK) {
      const fork = Number(mac.getxattr(at, called, null, 0, 0, NOFOLLOW));
      if (fork > 0) extras.fork = fork;
    } else if (name !== "" && name !== PROVENANCE && (isHere || TRAVELS.has(name))) {
      const value = whole((into, size) => mac.getxattr(at, called, into, size, 0, NOFOLLOW));
      if (value && (isHere || value.length <= MOST_TRAVELS)) (extras.extra ??= {})[name] = value.toString("base64");
    }
  }
  return extras;
}

/** A disk that has no room for such things goes without. `isHere`: they are from this computer. */
export function giveExtras(path: string, { extra }: Extras, isHere: boolean): void {
  const mac = system();
  if (!mac || !extra) return;
  const at = text(path);
  for (const [name, value] of Object.entries(extra)) {
    if (!isHere && !TRAVELS.has(name)) continue;
    const bytes = Buffer.from(value, "base64");
    if (bytes.length > 0) mac.setxattr(at, text(name), bytes, bytes.length, 0, NOFOLLOW);
  }
}

/** How `getattrlist` is asked for the flags of a file, and those with which nobody can move, change or delete it. */
const FLAGS = new Uint32Array([5, 0x4_0000, 0, 0, 0, 0]);
const LOCKED = 0x2 | 0x4;
/** A clone of a file that is "Locked" in the Finder is locked as well, and could not even get out of its folder. */
export function unlock(path: string): void {
  const mac = system();
  const at = text(path);
  const said = new Uint32Array(2);
  if (!mac || mac.getattrlist(at, FLAGS, said, said.byteLength, NOFOLLOW) !== 0 || (said[1]! & LOCKED) === 0) return;
  mac.lchflags(at, (said[1]! & ~LOCKED) >>> 0);
}

/** How `getattrlist` is asked what a disk can do, where its answer has that, and the part about attributes. */
const ASKS = new Uint32Array([5, 0, 0x8002_0000, 0, 0, 0]);
const ABLE = 2;
const HAS_ATTRIBUTES = 0x4000;
/** Whether a Mac keeps such things in files of their own there, "._a" beside "a", as on most USB sticks. */
export function keepsBeside(path: string): boolean {
  const mac = system();
  const said = new Uint32Array(9);
  if (!mac || mac.getattrlist(text(path), ASKS, said, said.byteLength, 0) !== 0) return false;
  return (said[ABLE]! & HAS_ATTRIBUTES) === 0;
}
/** Without the files of the others that are only kept beside them: they come and go with those. */
export function withoutBeside(names: string[]): string[] {
  const all = new Set(names);
  return names.filter((name) => !name.startsWith("._") || !all.has(name.slice(2)));
}

/** The resource fork of a file, as a file. */
export const forkOf = (path: string): string => `${path}/..namedfork/rsrc`;

/** What gives a folder its icon on a Mac. Windows allows no such name, and nobody else can use it. */
const isFolderIcon = ({ path }: DiskItem) => path.endsWith("/Icon\r");
/** Without what this computer could not keep. */
export const kept = (items: DiskItem[], isMac = process.platform === "darwin"): DiskItem[] =>
  isMac
    ? items
    : items.filter((item) => !isFolderIcon(item)).map((item) => ({ ...item, extra: undefined, fork: undefined }));
