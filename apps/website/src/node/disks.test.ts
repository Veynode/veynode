import { afterEach, beforeEach, expect, jest, test } from "bun:test";

import { Disk, entriesOf } from "./disks";

let mac: Disk;
let mini: Disk;
const paths = (disk: Disk, folder: string) =>
  disk
    .in(folder)
    .map(({ name }) => name)
    .toSorted();

beforeEach(() => {
  jest.useFakeTimers();
  mac = new Disk("/me", () => {});
  mini = new Disk("/me", () => {});
  mac.add("/me/a/deep", { name: "one.md", bytes: 5, changed: 1 });
  mini.add("/me/b", { name: "one.md", bytes: 9, changed: 1 });
});
afterEach(() => void jest.useRealTimers());

test("a folder comes to another computer with what is in it, and stays where it was", () => {
  mini.copy(
    "1",
    entriesOf(() => mac, "mac", ["/me/a"]),
    "/me/b",
    undefined,
  );
  expect(paths(mini, "/me/b")).toEqual(["one.md"]);
  jest.advanceTimersByTime(5000);
  expect(paths(mini, "/me/b/a/deep")).toEqual(["one.md"]);
  expect(paths(mac, "/me/a/deep")).toEqual(["one.md"]);
});

test("one of the same name is asked about, kept beside it, or comes back from the Trash", () => {
  const from = () => entriesOf(() => mac, "mac", ["/me/a/deep/one.md"]);
  expect(mini.copy("1", from(), "/me/b", undefined).same).toEqual(["one.md"]);
  mini.copy("1", from(), "/me/b", "both");
  jest.advanceTimersByTime(5000);
  expect(paths(mini, "/me/b")).toEqual(["one 2.md", "one.md"]);
  mini.copy("2", from(), "/me/b", "replace");
  jest.advanceTimersByTime(5000);
  expect(mini.at("/me/b/one.md").bytes).toBe(5);
});

test("a folder that the visitor drags in from their own computer comes with what is in it", () => {
  const items = [
    { path: "trip/day/1.jpg", bytes: 3, changed: 1 },
    { path: "trip/day", folder: true as const, changed: 1 },
    { path: "trip", folder: true as const, changed: 1 },
    { path: "other.txt", bytes: 1, changed: 1 },
  ];
  mini.copy(
    "1",
    entriesOf(() => mini, { items }, ["trip"]),
    "/me/b",
    undefined,
  );
  jest.advanceTimersByTime(5000);
  expect(paths(mini, "/me/b")).toEqual(["one.md", "trip"]);
  expect(paths(mini, "/me/b/trip/day")).toEqual(["1.jpg"]);
});

test("who lists a folder again hears of it when something changes", async () => {
  const { version } = await mac.list("/me/a", undefined);
  const next = mac.list("/me/a", version);
  mac.move("1", ["/me/a/deep/one.md"], "/me/a", undefined);
  expect((await next).entries.map(({ name }) => name).toSorted()).toEqual(["deep", "one.md"]);
});

test("what is let go in its own folder stays as it is", () => {
  mac.move("1", ["/me/a/deep/one.md"], "/me/a/deep", "both");
  expect(paths(mac, "/me/a/deep")).toEqual(["one.md"]);
});
