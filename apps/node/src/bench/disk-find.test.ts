import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import { findOnDisk } from "./disk-find";

function folder(...files: string[]): string {
  const root = mkdtempSync(join(tmpdir(), "veynode-find-"));
  for (const file of files) {
    mkdirSync(join(root, dirname(file)), { recursive: true });
    writeFileSync(join(root, file), "");
  }
  return root;
}
const find = async (text: string, root: string, most?: number) => {
  const about = { root, ...(most !== undefined && { most }) };
  let all = await findOnDisk(text, about);
  // On a busy computer the first answer comes before all is read.
  while (all.goesOn) all = await findOnDisk(text, { ...about, again: true });
  const { found, ...rest } = all;
  return {
    ...rest,
    found: found.map(({ path, folder: isFolder }) => path.slice(root.length + 1) + (isFolder ? "/" : "")),
  };
};

test("what is searched for is found by its name, and not in packages", async () => {
  const root = folder("x/Tide table.md", "node_modules/tide/table.md", "tide.md", "tides/a.md");
  expect(await find("tide", root)).toEqual({ found: ["tides/", "tide.md", "x/Tide table.md"], more: false });
  // Each word in the name of one, not in those of several beside each other.
  expect((await find("tides md", root)).found).toEqual([]);
  expect((await find("TABLE tide", root)).found).toEqual(["x/Tide table.md"]);
});

test("a name that a Mac keeps with its accents apart is found, and comes as it is on the disk", async () => {
  const name = "Cafe\u0301.txt";
  expect((await find("caf\u00e9", folder(name, "b.txt"))).found).toEqual([name]);
});

test("of more than there is room for the best come, and it says that there are more", async () => {
  const root = folder(...Array.from({ length: 2500 }, (_, i) => `d${i % 9}/a-note-${i}`), "far/away/note");
  const { found, more } = await find("note", root);
  expect(found).toHaveLength(100);
  expect(found[0]).toBe("far/away/note");
  expect(more).toBe(true);
});

test("a search that ends before it has seen all says so", async () => {
  const root = folder("note-1", "a/note-2", "a/b/note-3");
  expect(await find("note", root, 3)).toEqual({ found: ["note-1", "a/note-2"], more: false, cut: true });
});

test("a repeated query keeps original spellings and folders, and a different query starts afresh", async () => {
  const root = folder("Cafe\u0301.txt", "Note10.txt", "Note2.txt", "Notes/item");
  const expected = { found: ["Notes/", "Note2.txt", "Note10.txt"], more: false };
  expect(await find("note", root)).toEqual(expected);
  expect(await find(" NOTE ", root)).toEqual(expected);
  expect(await find("café", root)).toEqual({ found: ["Cafe\u0301.txt"], more: false });
  expect(await find("note", root)).toEqual(expected);
});

test("a later exact match displaces the last prefix match without losing the result limit", async () => {
  const root = folder(...Array.from({ length: 100 }, (_, i) => `note${i}`), "sub/note");
  expect(await find("note", root)).toEqual({
    found: ["sub/note", ...Array.from({ length: 99 }, (_, i) => `note${i}`)],
    more: true,
  });
});
