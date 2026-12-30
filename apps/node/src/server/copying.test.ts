import type { DiskCopy } from "@veynode/protocol";
import { afterAll, expect, test } from "bun:test";
import {
  chmodSync,
  closeSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  utimesSync,
  writeFileSync,
  writeSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { COMING, readPiece, walkDisk } from "../bench/disk";
import { extrasOf, forkOf, giveExtras, kept } from "../bench/mac-extras";
import { KeptCopies } from "../store/kept-copies";
import { Copying, type Source } from "./copying";
import { Given } from "./given";
import { Refused } from "./others";

const homes: string[] = [];
afterAll(() => homes.forEach((home) => rmSync(home, { recursive: true, force: true })));
function folder(): string {
  const home = mkdtempSync(join(tmpdir(), "veynode-copying-"));
  homes.push(home);
  return home;
}
const real: Source = { walk: (paths) => walkDisk(paths), piece: readPiece };

/** Copies from "far", which is this disk behind `source`. */
function copying(source: Partial<Source> = {}, trash?: (paths: string[]) => Promise<unknown>, home?: string) {
  let heard: (copy: DiskCopy) => void = () => {};
  const all = new Copying({
    source: () => ({ ...real, ...source }),
    folderOf: folder,
    onChange: (copies) => copies.forEach((copy) => heard({ ...copy })),
    stayAwake: () => {},
    patience: 5000,
    ...(trash && { trash }),
    ...(home && { kept: new KeptCopies(home) }),
  });
  const until = (is: (copy: DiskCopy) => boolean) =>
    new Promise<DiskCopy>((resolve) => {
      heard = (copy) => is(copy) && resolve(copy);
      all.all.forEach(heard);
    });
  return {
    all,
    until,
    over: () => until((copy) => copy.is !== "going" && copy.is !== "waiting"),
    begin: (paths: string[], to: string, same?: "both" | "skip") =>
      all.begin({ id: "1", from: "far", paths, to: { folder: to }, same }),
  };
}

test("a folder comes over whole: large files, empty ones, and who may run them", async () => {
  const [from, to] = [folder(), folder()];
  mkdirSync(join(from, "app/empty"), { recursive: true });
  const large = new Uint8Array(9 * 1024 * 1024 + 7).map((_, i) => i % 251);
  writeFileSync(join(from, "app/large"), large);
  writeFileSync(join(from, "app/none"), "");
  writeFileSync(join(from, "app/run.sh"), "#!/bin/sh");
  chmodSync(join(from, "app/run.sh"), 0o755);
  const { begin, over } = copying();
  expect(await begin([join(from, "app")], to)).toEqual({ same: [] });
  const bytes = large.length + 9;
  expect(await over()).toMatchObject({ is: "done", bytes, done: bytes, made: [join(to, "app")] });
  expect(readFileSync(join(to, "app/large")).equals(large)).toBe(true);
  expect(readdirSync(join(to, "app")).toSorted()).toEqual(["empty", "large", "none", "run.sh"]);
  expect(statSync(join(to, "app/run.sh")).mode & 0o777).toBe(0o755);
  expect(readdirSync(to)).toEqual(["app"]);
});

test("a line that breaks is waited for, and what came is not asked for again", async () => {
  const [from, to] = [folder(), folder()];
  writeFileSync(join(from, "a"), Buffer.alloc(3 * 1024 * 1024, 1));
  const asked: number[] = [];
  const { begin, over } = copying({
    piece: async (which) => {
      asked.push(which.from);
      if (which.from > 0 && asked.filter((one) => one === which.from).length === 1) throw new Error("It went away");
      return real.piece(which);
    },
  });
  await begin([join(from, "a")], to);
  expect((await over()).is).toBe("done");
  expect(asked.filter((one) => one === 0)).toHaveLength(1);
  expect(statSync(join(to, "a")).size).toBe(3 * 1024 * 1024);
});

test("one that fails, is stopped, or names a place outside leaves nothing behind", async () => {
  const from = folder();
  writeFileSync(join(from, "a"), "a");
  writeFileSync(join(from, "b"), "b");
  const paths = [join(from, "a"), join(from, "b")];

  const changed = folder();
  const failing = copying({
    piece: async (which) => {
      if (which.path.endsWith("b")) throw new Refused("This was changed");
      return real.piece(which);
    },
  });
  await failing.begin(paths, changed);
  expect(await failing.over()).toMatchObject({ is: "failed", why: "This was changed", made: [] });
  expect(readdirSync(changed)).toEqual([]);

  const stopped = folder();
  const hanging = copying({ piece: () => new Promise(() => {}) });
  await hanging.begin(paths, stopped);
  await hanging.until((copy) => copy.bytes > 0);
  hanging.all.stop("1");
  expect((await hanging.over()).is).toBe("stopped");
  expect(readdirSync(stopped)).toEqual([]);

  const outside = folder();
  const lying = copying({
    walk: async (which) => {
      const { items } = await real.walk(which);
      return { items: items.map((item) => ({ ...item, path: `a/../../${item.path}` })), left: 0 };
    },
  });
  await lying.begin(paths, outside);
  expect((await lying.over()).why).toStartWith("This name cannot be used");
  expect(readdirSync(outside)).toEqual([]);
});

test("where a name is there it is asked first, and one that is left out is not even fetched", async () => {
  const [from, to] = [folder(), folder()];
  writeFileSync(join(from, "a"), "new");
  writeFileSync(join(from, "b"), "b");
  writeFileSync(join(to, "a"), "old");
  const paths = [join(from, "a"), join(from, "b")];
  const fetched: string[] = [];
  const { all, begin, over } = copying({
    piece: (which) => {
      fetched.push(which.path);
      return real.piece(which);
    },
  });
  expect(await begin(paths, to)).toEqual({ same: ["a"] });
  expect(all.all).toEqual([]);
  await begin(paths, to, "skip");
  expect((await over()).made).toEqual([join(to, "b")]);
  expect(fetched).toEqual([paths[1]!]);
  expect(readFileSync(join(to, "a"), "utf8")).toBe("old");
});

test("nothing is written through a link that came with it", async () => {
  const [to, outside] = [folder(), folder()];
  const known = { version: "1", mode: 0o644, changed: 1000 };
  const { begin, over } = copying({
    walk: async () => ({
      items: [
        { ...known, is: "folder", path: "app", bytes: 0 },
        { ...known, is: "link", path: "app/out", bytes: 0, link: outside },
        { ...known, is: "file", path: "app/out/a", bytes: 1 },
      ],
      left: 0,
    }),
    piece: async () => Uint8Array.of(1),
  });
  await begin(["/far/app"], to);
  expect((await over()).is).toBe("failed");
  expect(readdirSync(outside)).toEqual([]);
});

const MIB = 1024 * 1024;
/** One that is begun by a node which ends while it waits for the rest. `asked`: what the next one asks for. */
async function cutShort(isThere: (from: number, path: string) => boolean) {
  const [from, to, home] = [folder(), folder(), folder()];
  mkdirSync(join(from, "app/in"), { recursive: true });
  const large = Buffer.from(new Uint8Array(4 * MIB + 5).map((_, i) => (i * 7) % 251));
  writeFileSync(join(from, "app/in/large"), large);
  writeFileSync(join(from, "app/small"), "small");
  symlinkSync("small", join(from, "app/link"));
  chmodSync(join(from, "app/small"), 0o444);
  let came = 0;
  const first = copying(
    {
      piece: async (which) => {
        if (!isThere(which.from, which.path)) throw new Error("It went away");
        came += which.bytes;
        return real.piece(which);
      },
    },
    undefined,
    home,
  );
  await first.begin([join(from, "app")], to);
  await first.until((copy) => copy.is === "waiting" && copy.done === came && came > 0);
  // It is no reason to put off an update.
  expect(first.all.isAtWork).toBe(false);
  first.all.close();
  await first.all.isThere("1");
  const asked: string[] = [];
  const next = (source: Partial<Source> = {}) =>
    copying(
      {
        piece: (which) => {
          asked.push(`${which.path.split("/").at(-1)} ${which.from / MIB}`);
          return real.piece(which);
        },
        ...source,
      },
      undefined,
      home,
    );
  const coming = () =>
    join(
      to,
      readdirSync(to).find((name) => name.startsWith(COMING))!,
    );
  const isWhole = () => {
    expect(readdirSync(to)).toEqual(["app"]);
    expect(readFileSync(join(to, "app/in/large")).equals(large)).toBe(true);
    expect(readFileSync(join(to, "app/link"), "utf8")).toBe("small");
    expect(statSync(join(to, "app/small")).mode & 0o777).toBe(0o444);
    expect(readdirSync(join(home, "copies"))).toEqual([]);
  };
  return { from, to, home, asked, next, coming, isWhole, bytes: large.length + 5 };
}

test("a copy goes on after a restart, and only what is missing is asked for", async () => {
  const { asked, next, isWhole, bytes } = await cutShort((from) => from < 2 * MIB);
  const { all, over } = next();
  const listed = Promise.withResolvers<void>();
  all.goOn(listed.promise);
  // A page that was there before finds it by its name, and nothing is asked before the computers are known.
  expect(all.all).toMatchObject([{ id: "1", names: ["app"] }]);
  expect(asked).toEqual([]);
  listed.resolve();
  expect(await over()).toMatchObject({ is: "done", bytes, done: bytes });
  expect(asked.toSorted()).toEqual(["large 2", "large 3", "large 4"]);
  isWhole();
});

test("what the disk lost of a piece that had come is asked for again", async () => {
  const { asked, next, coming, isWhole } = await cutShort((from) => from < 2 * MIB);
  const file = openSync(join(coming(), "app/in/large"), "r+");
  writeSync(file, Buffer.alloc(100), 0, 100, MIB + 10);
  closeSync(file);
  const { all, over } = next();
  all.goOn(Promise.resolve());
  expect((await over()).is).toBe("done");
  expect(asked.toSorted()).toEqual(["large 1", "large 2", "large 3", "large 4"]);
  isWhole();
});

test("one that goes on and is stopped, or whose files were changed meanwhile, leaves nothing behind", async () => {
  const stopped = await cutShort((from) => from < 2 * MIB);
  const one = stopped.next({ piece: () => new Promise(() => {}) });
  one.all.goOn(Promise.resolve());
  one.all.stop("1");
  expect((await one.over()).is).toBe("stopped");
  const changed = await cutShort((from) => from < 2 * MIB);
  const other = changed.next({ piece: () => Promise.reject(new Refused("This was changed")) });
  other.all.goOn(Promise.resolve());
  expect(await other.over()).toMatchObject({ is: "failed", why: "This was changed" });
  for (const { to, home } of [stopped, changed])
    expect([readdirSync(to), readdirSync(join(home, "copies"))]).toEqual([[], []]);
});

test("what had its place before a restart does not come a second time", async () => {
  const [from, to, home] = [folder(), folder(), folder()];
  for (const name of ["a", "b"]) writeFileSync(join(from, name), name);
  const paths = [join(from, "a"), join(from, "b")];
  const kept = new KeptCopies(home).begin({
    ...{ id: "1", from: "far", paths, names: ["a", "b"], to },
    coming: join(to, `${COMING}1`),
  });
  kept.found((await walkDisk(paths)).items);
  writeFileSync(join(to, "a"), "a");
  kept.settled("a", join(to, "a"));
  kept.leave();
  const { all, over } = copying({}, undefined, home);
  all.goOn(Promise.resolve());
  expect(await over()).toMatchObject({ is: "done", made: [join(to, "a"), join(to, "b")] });
  expect(readdirSync(to).toSorted()).toEqual(["a", "b"]);
});

/** A page that has these files, and answers what it is asked for. */
function page(files: Record<string, string>) {
  const given = new Given(
    Object.entries(files).map(([path, text]) =>
      path.endsWith("/")
        ? { path: path.slice(0, -1), folder: true as const, changed: 1000 }
        : { path, bytes: text.length, changed: 1000 },
    ),
  );
  const connect = (onAsked?: () => void) => {
    const { hear, lost } = given.connect(({ id, path, from, bytes }) => {
      if (onAsked) return onAsked();
      const text = files[path]!;
      const said = Buffer.from(text === "?" ? "It was changed" : text.slice(from, from + bytes));
      hear(Buffer.concat([Buffer.of(0, 0, 0, id, text === "?" ? 0 : 1), said]));
    });
    return lost;
  };
  return { given, connect };
}

test("files that only a page has come over, and go on when it is there again", async () => {
  const to = folder();
  const { given, connect } = page({ "app/": "", "app/in/": "", "app/in/a.txt": "one", "b.txt": "two" });
  const asked = Promise.withResolvers<void>();
  const lost = connect(asked.resolve);
  const { all, until, over } = copying();
  await all.begin({ id: "1", from: given, paths: ["app", "b.txt"], to: { folder: to } });
  await asked.promise;
  const waits = until(({ is }) => is === "waiting");
  lost();
  await waits;
  // Veynode does not update itself meanwhile.
  expect(all.isAtWork).toBe(true);
  connect();
  expect(await over()).toMatchObject({ is: "done", bytes: 6, made: [join(to, "app"), join(to, "b.txt")] });
  expect(all.isAtWork).toBe(false);
  expect(readFileSync(join(to, "app/in/a.txt"), "utf8")).toBe("one");
});

test("what a page cannot read any more ends the copy, and nothing of it stays", async () => {
  const to = folder();
  const { given, connect } = page({ "a.txt": "one", "b.txt": "?" });
  connect();
  const { all, over } = copying();
  await all.begin({ id: "1", from: given, paths: ["a.txt", "b.txt"], to: { folder: to } });
  expect(await over()).toMatchObject({ is: "failed", made: [] });
  expect(readdirSync(to)).toEqual([]);
});

test("what moves to another disk leaves its place only once it is there, and stays where it is after a stop", async () => {
  const [from, to] = [folder(), folder()];
  for (const name of ["x", "y"]) mkdirSync(join(from, name));
  writeFileSync(join(from, "x/a"), "1");
  writeFileSync(join(from, "y/a"), "2");
  writeFileSync(join(from, "near"), "near");
  writeFileSync(join(from, "last"), "last");
  const paths = ["x/a", "near", "y/a", "last"].map((name) => join(from, name));
  const gone: string[] = [];
  const { all, over } = copying({}, async ([path]) => {
    // What came by the same name before is not what this one replaces.
    expect(readFileSync(join(to, gone.length === 0 ? "a" : "a 2"), "utf8")).toBe(String(gone.length + 1));
    gone.push(path!);
    rmSync(path!);
    if (gone.length === 2) all.stop("1");
  });
  all.move("1", {
    from: paths,
    folder: to,
    same: "both",
    far: new Set([paths[0]!, paths[2]!, paths[3]!]),
    replaced: [],
  });
  const made = ["a", "near", "a 2"].map((name) => join(to, name));
  expect(await over()).toMatchObject({ is: "stopped", moves: true, bytes: 6, done: 2, made });
  expect(gone).toEqual([paths[0]!, paths[2]!]);
  expect(readdirSync(from).toSorted()).toEqual(["last", "x", "y"]);
  expect(readdirSync(to).toSorted()).toEqual(["a", "a 2", "near"]);
});

test("what a disk without a Trash keeps is said, and is in both places", async () => {
  const [from, to] = [folder(), folder()];
  const path = join(from, "a");
  writeFileSync(path, "a");
  const { all, over } = copying({}, () => Promise.reject(new Error("No")));
  all.move("1", { from: [path], folder: to, far: new Set([path]), replaced: [] });
  expect((await over()).why).toBe("It was copied, but is still where it was: that disk has no Trash. a");
  expect([readdirSync(from), readdirSync(to)]).toEqual([["a"], ["a"]]);
});

const TAGS = "com.apple.metadata:_kMDItemUserTags";
test.if(process.platform === "darwin")("tags and icons come along, also from another Mac", async () => {
  const from = folder();
  const value = (text: string) => Buffer.from(text).toString("base64");
  const app = join(from, "app");
  mkdirSync(app);
  writeFileSync(join(app, "a"), "a");
  const icon = new Uint8Array(1024 * 1024 + 5).map((_, i) => i % 251);
  writeFileSync(forkOf(join(app, "a")), icon);
  giveExtras(join(app, "a"), { extra: { [TAGS]: value("red"), "com.example.own": value("own") } }, true);
  giveExtras(app, { extra: { [TAGS]: value("blue") } }, true);
  // It cannot be written in once it is there.
  chmodSync(join(app, "a"), 0o444);
  const bytes = 1 + icon.length;

  for (const far of [true, false]) {
    const to = folder();
    const { all, over } = copying();
    // oxlint-disable-next-line no-await-in-loop
    await all.begin({ id: "1", ...(far && { from: "far" }), paths: [app], to: { folder: to } });
    // oxlint-disable-next-line no-await-in-loop
    expect(await over()).toMatchObject({ is: "done", bytes, done: bytes });
    expect(readFileSync(forkOf(join(to, "app/a"))).equals(icon)).toBe(true);
    const own = far ? {} : { "com.example.own": value("own") };
    expect(extrasOf(join(to, "app/a"), true).extra).toEqual({ [TAGS]: value("red"), ...own });
    expect(extrasOf(join(to, "app"), true).extra).toEqual({ [TAGS]: value("blue") });
    expect(statSync(join(to, "app/a")).mode & 0o777).toBe(0o444);
    expect(statSync(join(to, "app/a")).mtimeMs).toBeCloseTo(statSync(join(app, "a")).mtimeMs, -1);
  }
});

test("a computer that is no Mac gets nothing of a Mac's that it could not keep", () => {
  const item = { is: "file", bytes: 0, version: "", mode: 0o644, changed: 0 } as const;
  const all = kept(
    [
      { ...item, path: "app/Icon\r", fork: 9 },
      { ...item, path: "app/a", fork: 9, extra: {} },
    ],
    false,
  );
  expect(all).toEqual([{ ...item, path: "app/a" }]);
});

test.if(process.platform === "darwin")(
  "a file that is locked in the Finder is copied, and left ones block nothing",
  async () => {
    const [from, to] = [folder(), folder()];
    const lock = (path: string, how: string) => expect(Bun.spawnSync(["chflags", how, path]).exitCode).toBe(0);
    const locked = join(from, "a");
    writeFileSync(locked, "a");
    // Of a node that ended while it copied, more than a day ago.
    const left = join(to, `${COMING}1`);
    mkdirSync(left);
    writeFileSync(join(left, "b"), "b");
    utimesSync(left, 1000, 1000);
    for (const path of [locked, join(left, "b")]) lock(path, "uchg,hidden");
    try {
      const { all, over } = copying();
      await all.begin({ id: "1", paths: [locked], to: { folder: to } });
      expect(await over()).toMatchObject({ is: "done", made: [join(to, "a")] });
      expect(readdirSync(to).toSorted()).toEqual([`${COMING}1`, "a"]);
      // What else is said of it stays.
      expect(
        Bun.spawnSync(["stat", "-f", "%Sf", join(to, "a")])
          .stdout.toString()
          .trim(),
      ).toBe("hidden");
    } finally {
      for (const path of [locked, join(left, "b")]) lock(path, "nouchg");
    }
  },
);
