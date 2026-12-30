import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { EditorThemes, readTheme } from "./editor-themes";

let home: string;
beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), "veynode-themes-"));
});
afterEach(() => rmSync(home, { recursive: true }));

const tokenColors = [{ scope: "comment", settings: { foreground: "#888888" } }];

test("a theme is read as VS Code has it, with comments, and tells by its ground whether it is light", () => {
  const text = `\uFEFF{
    // mine
    "colors": { "editor.background": "#fafafa", "editor.foreground": null },
    "tokenColors": ${JSON.stringify(tokenColors)},
  }`;
  expect(readTheme(text)).toEqual({ type: "light", colors: { "editor.background": "#fafafa" }, tokenColors });
  expect(readTheme(JSON.stringify({ colors: { "editor.background": "#123" }, tokenColors })).type).toBe("dark");
  expect(readTheme(JSON.stringify({ type: "light", tokenColors })).type).toBe("light");
});

test("the themes are the files of the folder, those with a mistake say which, and no name leads out of it", async () => {
  const themes = new EditorThemes(home);
  expect((await themes.list()).themes).toEqual([]);
  const good = JSON.stringify({ type: "dark", tokenColors });
  writeFileSync(join(home, "themes", "Mine.json"), good);
  writeFileSync(join(home, "themes", "Half.json"), JSON.stringify({ include: "./dark.json", tokenColors }));
  writeFileSync(join(home, "outside.json"), good);
  expect((await themes.list()).themes.map(({ name, problem }) => [name, problem])).toEqual([
    ["Half", "It is only a part: the rest is in ./dark.json"],
    ["Mine", undefined],
  ]);
  expect((await themes.read("Mine")).tokenColors).toEqual(tokenColors);
  await expect(themes.read("../outside")).rejects.toThrow("There is no theme");
});
