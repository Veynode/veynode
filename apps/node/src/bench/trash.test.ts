import { afterAll, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { aboutNote, keepGone, mayTrash, putBack, returnKept, sinceThen } from "./trash";

const homes: string[] = [];
afterAll(() => homes.forEach((home) => rmSync(home, { recursive: true, force: true })));
function folder(files: Record<string, string> = {}): string {
  const home = mkdtempSync(join(tmpdir(), "veynode-trash-"));
  homes.push(home);
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(join(home, path, ".."), { recursive: true });
    writeFileSync(join(home, path), text);
  }
  return home;
}

test("a disk, the home folder and what it is in never go to the Trash", () => {
  expect(
    ["/", "/Users", "/Users/ada", "/Users/ada/a.txt", "/Users/bob"].map((path) => mayTrash(path, "/Users/ada")),
  ).toEqual([false, false, false, true, true]);
});

test("what comes back lies in the way of nothing, and either all of it does or none", async () => {
  const at = folder({ "bin/a": "a", "bin/b": "b", "own/b": "new" });
  const gone = ["a", "b"].map((name) => ({ from: join(at, "own", name), at: join(at, "bin", name) }));
  await expect(putBack(gone)).rejects.toThrow("something else with this name by now. b");
  expect(readdirSync(join(at, "own"))).toEqual(["b"]);
  rmSync(join(at, "own/b"));
  expect(keepGone("1", gone)).toEqual({ canReturn: true });
  await returnKept("1");
  expect(readFileSync(join(at, "own/b"), "utf8")).toBe("b");
  // Asked for once more, as the connection went before the answer.
  await returnKept("1");
  await expect(returnKept("2")).rejects.toThrow("It is in the Trash");
  expect(keepGone("3", [...gone, { from: "/x" }])).toEqual({ canReturn: false });
});

test("on Linux it is where the newest note about its path says", async () => {
  const at = folder({ "Trash/files/a b": "old", "Trash/files/a b.2": "new", "Trash/info/a b.trashinfo": "" });
  const [bin, from] = [join(at, "Trash/info"), "/home/ada/a b"];
  const note = (path: string) => `[Trash Info]\nPath=${path}\nDeletionDate=2026-12-29T10:00:00\n`;
  writeFileSync(join(bin, "a b.trashinfo"), note("/home/ada/a%20b"));
  const before = new Set([join(bin, "a b.trashinfo")]);
  writeFileSync(join(bin, "a b.2.trashinfo"), note("/home/ada/a%20b"));
  const known = { from, at: join(at, "Trash/files/a b.2"), note: join(bin, "a b.2.trashinfo") };
  expect(await sinceThen([from, "/home/ada/c"], [bin], before)).toEqual([known, { from: "/home/ada/c" }]);
});

test("a note on another disk of Linux is from where that begins, and one of Windows has its length first", () => {
  const text = Buffer.from("Path=in/a\n");
  const from = (note: string) => aboutNote(note, text)?.from;
  expect(from("/media/ada/stick/.Trash-1000/info/a.trashinfo")).toBe("/media/ada/stick/in/a");
  expect(from("/media/ada/stick/.Trash/1000/info/a.trashinfo")).toBe("/media/ada/stick/in/a");
  const path = Buffer.from("C:\\Users\\ada\\ä.txt\0", "utf16le");
  const [head, length] = [Buffer.alloc(24), Buffer.alloc(4)];
  head.writeBigInt64LE(2n);
  length.writeInt32LE(path.length / 2);
  expect(aboutNote("/bin/$IAB12.txt", Buffer.concat([head, length, path]))).toEqual({
    from: "C:\\Users\\ada\\ä.txt",
    at: "/bin/$RAB12.txt",
  });
  expect(aboutNote("/bin/$IAB12.txt", Buffer.alloc(3))).toBeUndefined();
});
