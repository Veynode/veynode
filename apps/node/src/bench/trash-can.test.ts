import { expect, test } from "bun:test";
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { type Bin, emptyTrash, originsIn, restore, trashed } from "./trash-can";

const utf16 = (text: string) => Buffer.from(text, "utf16le").swap16();
const count = (text: string) => {
  const four = Buffer.alloc(4);
  four.writeUInt32BE(text.length);
  return four;
};
/** A record of a `.DS_Store`. */
const record = (name: string, id: string, value: string) =>
  Buffer.concat([count(name), utf16(name), Buffer.from(`${id}ustr`), count(value), utf16(value)]);

test("a Mac says in .DS_Store where each thing in the Trash was, and what it was called there", () => {
  const store = Buffer.concat([
    Buffer.from("some tree"),
    record("a 2.txt", "ptbL", "Users/me/Desktop/"),
    record("a 2.txt", "ptbN", "a.txt"),
  ]);
  expect(originsIn(store).get("a 2.txt")).toEqual({ folder: "Users/me/Desktop/", was: "a.txt" });
});

test("what is in the Trash goes back to where it was, and emptying deletes no more than that", async () => {
  const root = await mkdtemp(join(tmpdir(), "vn-trash-"));
  try {
    const bin: Bin = { is: "xdg", folder: join(root, "Trash") };
    const home = join(root, "home");
    for (const folder of [home, join(bin.folder, "files", "folder"), join(bin.folder, "info")])
      await mkdir(folder, { recursive: true });
    await writeFile(join(home, "kept.txt"), "kept");
    await writeFile(join(bin.folder, "files", "a.txt"), "a");
    await symlink(join(home, "kept.txt"), join(bin.folder, "files", "folder", "link"));
    for (const name of ["a.txt", "folder"])
      await writeFile(
        join(bin.folder, "info", `${name}.trashinfo`),
        `[Trash Info]\nPath=${encodeURI(join(home, name))}\nDeletionDate=2026-01-02T03:04:05\n`,
      );

    const { items } = await trashed([bin]);
    expect(
      items.map(({ name, from }) => [name, from]).toSorted((a, b) => String(a[0]).localeCompare(String(b[0]))),
    ).toEqual([
      ["a.txt", home],
      ["folder", home],
    ]);

    await restore([items.find(({ name }) => name === "a.txt")!.at], [bin]);
    expect(await readFile(join(home, "a.txt"), "utf8")).toBe("a");
    await expect(restore([join(home, "kept.txt")], [bin])).rejects.toThrow("not in the Trash");

    await emptyTrash([bin]);
    expect((await trashed([bin])).items).toEqual([]);
    expect(await readFile(join(home, "kept.txt"), "utf8")).toBe("kept");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
