import { expect, test } from "bun:test";

import { plainText } from "./plain-text";

test("it reads as it looked: no colors, and what was written over is gone", () => {
  const read = (output: string) => plainText(output).lines;
  expect(read("\x1b]0;title\x07\x1b[1;32mok\x1b[0m\r\n\x1b(Bdone\r\n\r\n")).toEqual(["ok", "done"]);
  expect(read("10%\r100%\r\n")).toEqual(["100%"]);
  expect(read("long line\rshort\x1b[K")).toEqual(["short"]);
  expect(read("lx\b \bs\r\na\tb")).toEqual(["ls", "a       b"]);
  // Two lines that a program keeps up to date.
  expect(read("a 1\r\nb 1\r\n\x1b[2A\x1b[Ka 2\r\n\x1b[Kb 2\r\nend")).toEqual(["a 2", "b 2", "end"]);
  // Wide characters are two columns.
  expect(read("价格 1\x1b[1D2\r\n")).toEqual(["价格 2"]);
  for (const clear of ["\x1b[H\x1b[2J\x1b[3J", "\x1b[H\x1b[J", "\x1bc"])
    expect(read(`old\r\n${clear}new`)).toEqual(["new"]);
});

test("a full-screen program is told of, not read", () => {
  const editor = "$ vim\r\n\x1b[?1049;25h\x1b[H~ a file";
  expect(plainText(editor)).toEqual({ lines: ["$ vim"], fullScreen: true });
  expect(plainText(`${editor}\x1b[?1049l$ `)).toEqual({ lines: ["$ vim", "$"], fullScreen: false });
});

test("a cursor that is sent far away stays on the screen, and a small output asks for no more than there is memory", () => {
  const far = (code: string) => plainText(`a\x1b[4000000000${code}b`).lines;
  expect(far("B")).toHaveLength(500);
  expect(far("C")).toEqual([`a${" ".repeat(998)}b`]);
  expect(far("G")).toEqual([`a${" ".repeat(998)}b`]);
  // The same place each time: it goes down only with a new line.
  expect(plainText("\x1b[999Bx".repeat(1000)).lines).toHaveLength(500);
  const { lines } = plainText("\x1b[999Cx\r\n".repeat(100_000));
  expect(lines).toHaveLength(100_000);
  expect(lines.reduce((all, line) => all + line.length, 0)).toBeLessThan(3_000_000);
});
