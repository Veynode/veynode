import { expect, test } from "bun:test";
import { snapToWord } from "./caret";

// As measured in iOS 27.3, for a tap where the first bar is.
test("a tap puts the caret at an edge of the word it is in, as iOS does", () => {
  for (const [tapped, put] of [
    ["at t|he side", "at |the side"],
    ["at th|e side", "at the| side"],
    ["at |the side", "at |the side"],
    ["side,| don't", "side,| don't"],
    ["d|on't go", "|don't go"],
    ["don|'t go", "don't| go"],
    ["Ok!  two\nf|oo", "Ok!  two\n|foo"],
    ["wrap.\n|\nfoo", "wrap.\n|\nfoo"],
    ["打开键|盘，输入", "打开|键盘，输入"],
    ["files.|", "files.|"],
  ] as const) {
    const at = snapToWord(tapped.replace("|", ""), tapped.indexOf("|"));
    const text = tapped.replace("|", "");
    expect(`${text.slice(0, at)}|${text.slice(at)}`).toBe(put);
  }
});
