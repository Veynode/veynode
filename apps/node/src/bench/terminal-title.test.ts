import { expect, test } from "bun:test";

import { TerminalTitle } from "./terminal-title";

const bytes = (text: string) => new TextEncoder().encode(text);

test("parses OSC 0 and OSC 2 with BEL or ST, and ignores other OSC codes", () => {
  const parser = new TerminalTitle();
  expect(parser.feed(bytes("plain text"))).toBeUndefined();
  expect(parser.feed(bytes("\x1b]0;🏃 Determine next development steps\x07"))).toBe(
    "🏃 Determine next development steps",
  );
  // OSC 1 (icon name), OSC 7 (cwd), OSC 8 (hyperlink), and OSC 52 (clipboard) do not change the title.
  expect(
    parser.feed(
      bytes(
        "\x1b]1;short\x07\x1b]7;file://mac/tmp\x1b\\\x1b]8;;https://example.com\x07link\x1b]8;;\x07\x1b]52;c;YQ==\x07",
      ),
    ),
  ).toBeUndefined();
  expect(parser.title).toBe("🏃 Determine next development steps");
  // ST terminator, semicolons inside title, and UTF-8 bytes containing 0x9c (✅ = E2 9C 85, ✨ = E2 9C A8).
  expect(parser.feed(bytes("\x1b]2;✅ Done; ✨ ready\x1b\\"))).toBe("✅ Done; ✨ ready");
  // Repeating the same title reports no change.
  expect(parser.feed(bytes("\x1b]0;✅ Done; ✨ ready\x07"))).toBeUndefined();
  // An empty payload clears the title.
  expect(parser.feed(bytes("\x1b]2;\x07"))).toBe("");
});

test("handles escape sequences and UTF-8 characters split across arbitrary chunks", () => {
  const parser = new TerminalTitle();
  const payload = bytes("before\x1b]0;🏃 中文 ✨\x1b\\after");
  const seen: string[] = [];
  for (let i = 0; i < payload.length; i++) {
    const title = parser.feed(payload.subarray(i, i + 1));
    if (title !== undefined) seen.push(title);
  }
  expect(seen).toEqual(["🏃 中文 ✨"]);
});

test("discards aborted or unterminated OSC sequences and recovers for the next one", () => {
  const parser = new TerminalTitle();
  expect(parser.feed(bytes("\x1b]0;aborted\x18text\x1b]2;also aborted\x1atext"))).toBeUndefined();
  expect(parser.feed(bytes("\x1b]0;interrupted\x1b[31mred\x1b]2;kept\x07"))).toBe("kept");
  expect(parser.feed(bytes("\x1b]0;overtaken\x1b]2;winner\x1b\\"))).toBe("winner");
});

test("pushes and pops titles with CSI 22/23 and resets on RIS", () => {
  const parser = new TerminalTitle();
  // Pushing before any title saves empty, so popping after vim exits clears the title.
  expect(parser.feed(bytes("\x1b[22;0t\x1b]2;index.ts - VIM\x07"))).toBe("index.ts - VIM");
  expect(parser.feed(bytes("\x1b[23;0t"))).toBe("");
  expect(parser.feed(bytes("\x1b]2;shell\x07"))).toBe("shell");
  // Target 1 is icon-only and ignored; target 2 saves and restores the window title.
  expect(parser.feed(bytes("\x1b[22;2t\x1b[22;1t\x1b]2;editor\x07"))).toBe("editor");
  expect(parser.feed(bytes("\x1b[23;1t"))).toBeUndefined();
  expect(parser.feed(bytes("\x1b[23;2t"))).toBe("shell");
  // RIS clears the title and stack.
  expect(parser.feed(bytes("\x1b[22;2t\x1bc"))).toBe("");
  expect(parser.feed(bytes("\x1b[23;2t"))).toBeUndefined();
});

test("strips control characters and truncates overly long titles without splitting surrogate pairs", () => {
  const parser = new TerminalTitle();
  expect(parser.feed(bytes("\x1b]0;  first\tsecond\r\nthird\x00  \x07"))).toBe("first second third");
  const over = `${"a".repeat(199)}🏃extra`;
  const truncated = parser.feed(bytes(`\x1b]0;${over}\x07`))!;
  expect(truncated).toBe("a".repeat(199));
  // Payloads larger than the raw byte cap still terminate cleanly without stray replacement characters.
  const huge = `${"x".repeat(1023)}🏃${"y".repeat(2000)}`;
  expect(parser.feed(bytes(`\x1b]2;${huge}\x07`))).toBe("x".repeat(200));
});
