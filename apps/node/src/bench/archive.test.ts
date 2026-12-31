import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdir, mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";

import { compressOnDisk, extractOnDisk } from "./archive";

let folder: string;
beforeEach(async () => (folder = await mkdtemp(join(tmpdir(), "vn-archive-"))));
afterEach(() => rm(folder, { recursive: true, force: true }));

const read = (...path: string[]) => Bun.file(join(folder, ...path)).text();

test("one folder goes into an archive by its name, and comes out beside what is there", async () => {
  await mkdir(join(folder, "-a b"));
  await Bun.write(join(folder, "-a b", "中文.txt"), "one");
  const archive = await compressOnDisk([join(folder, "-a b")]);
  expect(basename(archive)).toBe("-a b.zip");
  expect(basename(await extractOnDisk(archive))).toBe("-a b 2");
  expect(await read("-a b 2", "中文.txt")).toBe("one");
});

test("several come out in a folder by the archive's name, and nothing is left behind", async () => {
  await Bun.write(join(folder, "-x"), "x");
  await Bun.write(join(folder, "y"), "y");
  const archive = await compressOnDisk([join(folder, "-x"), join(folder, "y")]);
  expect(basename(await extractOnDisk(archive))).toBe("Archive");
  expect(await read("Archive", "-x")).toBe("x");
  expect((await readdir(folder)).toSorted()).toEqual(["-x", "Archive", "Archive.zip", "y"]);
});

test("a damaged archive makes nothing", async () => {
  await Bun.write(join(folder, "bad.zip"), "no zip");
  await expect(extractOnDisk(join(folder, "bad.zip"))).rejects.toThrow("could not be extracted");
  expect(await readdir(folder)).toEqual(["bad.zip"]);
});
