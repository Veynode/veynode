import { expect, test } from "bun:test";

import { menuKeys, registryText } from "./windows-shell";

test("a command with quotes and backslashes stays the same in the registry, and a key can go", () => {
  const command = String.raw`"C:\Me & Co\vn.exe" show folder "%V\."`;
  expect(
    registryText({ "HKEY_CURRENT_USER\\a": { "": command, Icon: "C:\\i.ico" }, "HKEY_CURRENT_USER\\b": undefined }),
  ).toBe(
    String.raw`Windows Registry Editor Version 5.00

[HKEY_CURRENT_USER\a]
@="\"C:\\Me & Co\\vn.exe\" show folder \"%V\\.\""
"Icon"="C:\\i.ico"

[-HKEY_CURRENT_USER\b]

`.replaceAll("\n", "\r\n"),
  );
});

test("the menu of a folder runs the command with its path", () => {
  const keys = menuKeys({ program: "C:\\conhost.exe", words: "--headless vn.exe" }, "C:\\i.ico");
  expect(keys["HKEY_CURRENT_USER\\Software\\Classes\\Directory\\Background\\shell\\Veynode\\command"]).toEqual({
    "": String.raw`"C:\conhost.exe" --headless vn.exe show folder "%V\."`,
  });
  expect(Object.keys(keys)).toHaveLength(6);
});
