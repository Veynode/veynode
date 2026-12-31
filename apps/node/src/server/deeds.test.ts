import { expect, test } from "bun:test";

import { isBrowsed, isDeed, isPageAsked, isTyped } from "./deeds";

const bytes = (text: string) => new TextEncoder().encode(text);

test("what a terminal says by itself is not typed", () => {
  const said = [
    "\x1b[12;40R",
    "\x1b[?62;22c",
    "\x1b[0n\x1b[I",
    "\x1b[O",
    "\x1b]11;rgb:0000/0000/0000\x07",
    "\x1bP>|x\x1b\\",
  ];
  expect(said.filter((text) => isTyped(bytes(text)))).toEqual([]);
  const typed = ["a", "\r", "\x1b", "\x1b[A", "\x1b[<0;3;4M", "\x1b[97;5u", "\x1b[200~pasted\x1b[201~"];
  expect(typed.filter((text) => !isTyped(bytes(text)))).toEqual([]);
});

test("in a web tab only the hand of the person counts", () => {
  const says = (method: string, params?: object) => isBrowsed(bytes(`\0${JSON.stringify({ id: 1, method, params })}`));
  expect(["Input.insertText", "Page.navigate", "Page.reload"].filter((method) => says(method))).toHaveLength(3);
  expect(["Veynode.drawn", "Veynode.show", "Page.getFrameTree"].filter((method) => says(method))).toEqual([]);
  // The page tries again by itself to reach a server that is not there.
  expect(says("Page.navigate", { url: "http://localhost:3000/", byItself: true })).toBe(false);
});

test("a forwarded port counts when a page is asked for, not for what the page does by itself", () => {
  const frame = (text: string, kind = 1) => new Uint8Array([0, 0, 0, 1, kind, ...bytes(text)]);
  const request = (mode: string) => `GET / HTTP/1.1\r\nHost: localhost\r\nSec-Fetch-Mode: ${mode}\r\n\r\n`;
  expect(isPageAsked(frame(request("navigate")))).toBe(true);
  expect(isPageAsked(frame(request("cors")))).toBe(false);
  expect(isPageAsked(frame(request("websocket")))).toBe(false);
  expect(isPageAsked(frame(request("navigate"), 4))).toBe(false);
  expect(isPageAsked(frame("\x81\x04ping"))).toBe(false);
});

test("a page that follows what it shows does not count, the first look and a change do", () => {
  expect(isDeed("disk/list", { path: "/a" }, {})).toBe(true);
  expect(isDeed("disk/list", { path: "/a", known: "1" }, {})).toBe(false);
  // Nothing was there to show, and the page asks again.
  expect(isDeed("disk/list", { path: "/a" }, null)).toBe(false);
  expect(isDeed("disk/rename", { path: "/a", name: "b" }, "/b")).toBe(true);
  expect(isDeed("disk/places", {}, {})).toBe(false);
});
