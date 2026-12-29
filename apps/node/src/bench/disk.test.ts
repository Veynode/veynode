import { afterAll, expect, test } from "bun:test";
import {
  linkSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  aboutOnDisk,
  COMING,
  findOnDisk,
  copyName,
  freeName,
  listDisk,
  mayTrash,
  moveOnDisk,
  readPiece,
  renameOnDisk,
  settle,
  walkDisk,
} from "./disk";
import { withoutBeside } from "./mac-extras";

const homes: string[] = [];
afterAll(() => homes.forEach((home) => rmSync(home, { recursive: true, force: true })));
function folder(files: Record<string, string> = {}): string {
  const home = mkdtempSync(join(tmpdir(), "veynode-disk-"));
  homes.push(home);
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(join(home, path, ".."), { recursive: true });
    writeFileSync(join(home, path), text);
  }
  return home;
}

test("a folder is listed once more only when something in it is different, and never with what is on its way", async () => {
  const at = folder({
    "b.txt": "b",
    "a10.txt": "",
    "a9.txt": "",
    ".env": "x",
    "src/in.ts": "",
    [`${COMING}1/half`]: "",
  });
  const first = await listDisk(at);
  expect(first?.entries.map(({ name, folder, hidden }) => [name, folder ?? false, hidden ?? false])).toEqual([
    ["src", true, false],
    [".env", false, true],
    ["a9.txt", false, false],
    ["a10.txt", false, false],
    ["b.txt", false, false],
  ]);
  expect(await listDisk(at, first!.version)).toBeNull();
  writeFileSync(join(at, "b.txt"), "longer");
  expect((await listDisk(at, first!.version))?.entries.at(-1)?.bytes).toBe(6);
});

test("a folder is as large as all in it, without what links in it lead to", async () => {
  const at = folder({ "a.txt": "abc", "src/deep/b.txt": "12345" });
  symlinkSync(at, join(at, "src/round"));
  const link = (await aboutOnDisk(join(at, "src/round"))).bytes;
  expect(await aboutOnDisk(at)).toMatchObject({ folder: true, bytes: 8 + link, items: 3 });
  expect((await aboutOnDisk(at, 1)).more).toBe(true);
});

test("a name is only a name, and never another's", async () => {
  const at = folder({ "a.txt": "a", "b.txt": "b" });
  await expect(renameOnDisk(join(at, "a.txt"), "../a.txt")).rejects.toThrow("Nothing can have this name");
  await expect(renameOnDisk(join(at, "a.txt"), "b.txt")).rejects.toThrow("already something");
  await renameOnDisk(join(at, "a.txt"), "A.txt");
  expect(readdirSync(at).toSorted()).toEqual(["A.txt", "b.txt"]);
  // Two names of one file: the system would do nothing, and say that all went well.
  linkSync(join(at, "b.txt"), join(at, "c.txt"));
  await expect(renameOnDisk(join(at, "b.txt"), "c.txt")).rejects.toThrow("already something");
});

test("two that come by the same name in the same moment both stay", async () => {
  const [one, two, to] = [folder({ "a.txt": "one" }), folder({ "a.txt": "two" }), folder()];
  await Promise.all([one, two].map((from) => settle(join(from, "a.txt"), to, "both")));
  const names = readdirSync(to);
  expect(names.map((name) => readFileSync(join(to, name), "utf8")).toSorted()).toEqual(["one", "two"]);
});

test("a free name has its number before the ending", async () => {
  const at = folder({ "a.tar": "", "a 2.tar": "", ".env": "" });
  const names = await Promise.all(["a.tar", ".env", "new"].map((name) => freeName(at, name)));
  expect(names).toEqual(["a 3.tar", ".env 2", "new"]);
});

test("a copy is called one, and a copy of that has the next number", async () => {
  const at = folder({ "a.txt": "", "a copy.txt": "", "b.txt": "" });
  const names = await Promise.all(["a.txt", "a copy.txt", "b.txt"].map((name) => copyName(at, name)));
  expect(names).toEqual(["a copy 2.txt", "a copy 2.txt", "b copy.txt"]);
});

const move = (paths: string[], to: string, same?: "both" | "replace" | "skip") =>
  moveOnDisk(paths, to, same, () => {
    throw new Error("It is on one disk");
  });

test("a move asks first where a name is there, and can keep both or leave one out", async () => {
  const at = folder({ "a.txt": "new", "c.txt": "c", "to/a.txt": "old" });
  const [paths, to] = [[join(at, "a.txt"), join(at, "c.txt")], join(at, "to")];
  expect(await move(paths, to)).toEqual({ same: ["a.txt"], made: [] });
  expect(readdirSync(to)).toEqual(["a.txt"]);
  expect((await move(paths, to, "skip")).made).toHaveLength(1);
  await move([paths[0]!], to, "both");
  expect(readdirSync(to).toSorted()).toEqual(["a 2.txt", "a.txt", "c.txt"]);
  expect(readFileSync(join(to, "a.txt"), "utf8")).toBe("old");
  await expect(move([to], to)).rejects.toThrow("into itself");
});

test("a move that would replace the folder it comes out of, or itself, throws nothing away", async () => {
  const at = folder({ "a/a": "in it", "b.txt": "b" });
  await expect(move([join(at, "a/a")], at, "replace")).rejects.toThrow("It is in what it would replace");
  expect(readFileSync(join(at, "a/a"), "utf8")).toBe("in it");
  const link = join(folder(), "link");
  symlinkSync(at, link);
  expect(await move([join(link, "b.txt")], at, "replace")).toEqual({ same: [], made: [] });
  expect(readFileSync(join(at, "b.txt"), "utf8")).toBe("b");
  await expect(move([join(at, "gone"), join(at, "b.txt")], join(at, "a"))).rejects.toThrow("not there any more");
  expect(readdirSync(at).toSorted()).toEqual(["a", "b.txt"]);
});

test("two of the same name that move together do not replace each other", async () => {
  const at = folder({ "x/a": "1", "y/a": "2", "to/b": "" });
  await move([join(at, "x/a"), join(at, "y/a")], join(at, "to"), "replace");
  expect(readdirSync(join(at, "to")).toSorted()).toEqual(["a", "a 2", "b"]);

  const left = folder({ "x/a": "1", "y/a": "2", "to/a": "old" });
  expect((await move([join(left, "x/a"), join(left, "y/a")], join(left, "to"), "skip")).made).toEqual([]);
  expect(readdirSync(join(left, "to"))).toEqual(["a"]);
});

test("a move that ends halfway says how much of it was done", async () => {
  const at = folder({ "x/a": "1", "to/b": "" });
  // The second one goes along with the first.
  await expect(move([join(at, "x"), join(at, "x/a")], join(at, "to"))).rejects.toThrow("1 of 2 were moved");
  expect(readdirSync(join(at, "to")).toSorted()).toEqual(["b", "x"]);
});

test("a tree has each folder before what is in it, and a link as a link", async () => {
  const at = folder({ "app/src/a.ts": "abc" });
  symlinkSync("/etc", join(at, "app/out"));
  const { items } = await walkDisk([join(at, "app")]);
  const paths = items.map(({ path }) => path);
  expect(paths.toSorted()).toEqual(["app", "app/out", "app/src", "app/src/a.ts"]);
  expect(paths.indexOf("app/src")).toBeLessThan(paths.indexOf("app/src/a.ts"));
  expect(items.find(({ path }) => path === "app/out")).toMatchObject({ is: "link", link: "/etc" });
});

test("a piece is only of the version that was asked for", async () => {
  const at = join(folder({ "a.txt": "hello world" }), "a.txt");
  const [item] = (await walkDisk([at])).items;
  expect(new TextDecoder().decode(await readPiece({ path: at, version: item!.version, from: 6, bytes: 100 }))).toBe(
    "world",
  );
  writeFileSync(at, "something else");
  await expect(readPiece({ path: at, version: item!.version, from: 0, bytes: 5 })).rejects.toThrow("was changed");
});

test("what is searched for is found by its name, and not in packages", async () => {
  const at = folder({ "x/Tide table.md": "", "node_modules/tide/table.md": "", "tide.md": "" });
  const { found, more } = await findOnDisk("tide", at);
  expect(found.map(({ path }) => path.slice(at.length + 1))).toEqual(["tide.md", "x/Tide table.md"]);
  expect(more).toBe(false);
});

test("a disk, the home folder and what it is in never go to the Trash", () => {
  expect(
    ["/", "/Users", "/Users/ada", "/Users/ada/a.txt", "/Users/bob"].map((path) => mayTrash(path, "/Users/ada")),
  ).toEqual([false, false, false, true, true]);
});

test("what a Mac keeps beside a file on a USB stick is none of its own, and one alone is", () => {
  expect(withoutBeside(["a", "._a", "._b", ".c"])).toEqual(["a", "._b", ".c"]);
});
