import type { DiskCopy, Params } from "@veynode/protocol";
import { beforeEach, expect, test } from "bun:test";

import type { Ask } from "./consent";
import { Consent } from "./consent";
import { copyTools, type Files, placeOf } from "./copy-tool";
import type { OtherComputer } from "./other-computer";
import { runTool } from "./tool";

const copied: DiskCopy = {
  ...{ id: "", names: ["a.txt"], is: "done", made: ["/Users/me/in/a.txt"], done: 1, bytes: 1 },
} as unknown as DiskCopy;

let isOpen: boolean;
let asked: string[];
let begun: { on: string; copy: Params<"disk/copy"> }[];
let stopped: string[];
let same: string[];
let now: DiskCopy | undefined;
let consent: Consent;
let ending: AbortController;

const filesOf = (on: string): Files => ({
  home: async () => "/Users/me",
  get: async (copy) => {
    begun.push({ on, copy });
    return { same };
  },
  copy: async () => now,
  stop: async (id) => void stopped.push(id),
});

const ask: Ask = async (title, _text, options, _signal, does) => {
  asked.push(`${title}: ${options.map(({ optionId }) => optionId).join(" ")}`);
  await does?.(() => {});
  return "once";
};

beforeEach(() => {
  [isOpen, asked, begun, stopped, same, now] = [false, [], [], [], [], copied];
  consent = new Consent();
  consent.isBypassed = () => true;
  ending = new AbortController();
});

const copy = async (args: object) => {
  const mini = {
    ...{ id: "far", name: "Mini", files: filesOf("Mini") },
    commands: { isOpen: async () => isOpen },
  } as unknown as OtherComputer;
  const tools = copyTools({
    ...{ own: filesOf("here"), device: () => "near", folder: "/p" },
    computer: (name) => (name ? mini : undefined),
    consent: () => consent,
    ask,
    onlyReads: () => false,
    until: () => ending.signal,
    left: () => 1_000,
  });
  const { content } = await runTool(tools, "copy_files", { paths: ["a.txt"], folder: "~/in", ...args });
  return content.map((part) => (part.type === "text" ? part.text : "")).join("");
};

test("a path is from the folder of the chat here and from the home folder elsewhere", () => {
  expect(placeOf("~/a", "/Users/me", "/p")).toBe("/Users/me/a");
  expect(placeOf("../a", "/Users/me", "/p/q")).toBe("/p/a");
  expect(placeOf("/x/../a", "/Users/me", "/p")).toBe("/a");
  expect(placeOf("C:\\a\\b", "C:/Users/me", "C:/p")).toBe("C:/a/b");
  expect(placeOf("a\\b", "C:\\Users\\me", "C:\\p")).toBe("C:/p/a/b");
  // There it may be in a name.
  expect(placeOf("a\\b", "/home/me", "/p")).toBe("/p/a\\b");
});

test("the computer that they go to gets them, by the id of the one that has them", async () => {
  isOpen = true;
  expect(await copy({ to: "Mini" })).toContain("/Users/me/in/a.txt");
  expect(begun[0]).toMatchObject({
    on: "Mini",
    copy: { from: "near", paths: ["/p/a.txt"], to: { folder: "/Users/me/in" } },
  });
  await copy({ from: "Mini" });
  expect(begun[1]).toMatchObject({ on: "here", copy: { from: "far", paths: ["/Users/me/a.txt"] } });
});

test("a computer that is closed to agents is asked about each time, also in Bypass", async () => {
  await copy({ to: "Mini" });
  await copy({ to: "Mini" });
  expect(asked).toHaveLength(2);
  expect(asked[0]).not.toContain("always");
  isOpen = true;
  await copy({ to: "Mini" });
  expect(asked).toHaveLength(2);
});

test("a yes that did nothing, as the names are there, holds for the next call, but not to replace them", async () => {
  same = ["a.txt"];
  expect(await copy({ to: "Mini" })).toContain("Nothing was copied");
  same = [];
  await copy({ to: "Mini", same: "both" });
  expect(asked).toHaveLength(1);
  await copy({ to: "Mini", same: "replace" });
  expect(asked).toHaveLength(2);
});

test("a stop of the agent stops the copy", async () => {
  now = { ...copied, is: "going" };
  const going = copy({ to: "Mini" });
  while (begun.length === 0) await new Promise(setImmediate);
  ending.abort(new Error("Stopped"));
  await going.catch(() => {});
  expect(stopped).toEqual([begun[0]!.copy.id]);
});
