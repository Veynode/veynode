import type { DiskCopy } from "@veynode/protocol";
import { afterAll, expect, test } from "bun:test";
import { chmodSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { readPiece, walkDisk } from "../bench/disk";
import { Copying, type Source } from "./copying";
import { Refused } from "./others";

const homes: string[] = [];
afterAll(() => homes.forEach((home) => rmSync(home, { recursive: true, force: true })));
function folder(): string {
  const home = mkdtempSync(join(tmpdir(), "veynode-copying-"));
  homes.push(home);
  return home;
}
const real: Source = {
  walk: walkDisk,
  piece: ({ path, version, from, bytes }) => readPiece(path, version, from, bytes),
};

/** Copies from "far", which is this disk behind `source`. */
function copying(source: Partial<Source> = {}) {
  let heard: (copy: DiskCopy) => void = () => {};
  const all = new Copying({
    source: () => ({ ...real, ...source }),
    folderOf: folder,
    onChange: (copies) => copies.forEach((copy) => heard({ ...copy })),
    stayAwake: () => {},
    patience: 5000,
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
