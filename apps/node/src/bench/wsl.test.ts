import { expect, test } from "bun:test";

import { distrosIn, wslLine } from "./wsl";

test("the Linux systems of WSL are read, without those for containers", () => {
  const key = String.raw`HKEY_CURRENT_USER\Software\Microsoft\Windows\CurrentVersion\Lxss\{0-1}`;
  const said = ["Ubuntu-24.04", "docker-desktop", "Arch Linux"].map(
    (name) => `\r\n${key}\r\n    DistributionName    REG_SZ    ${name}\r\n`,
  );
  expect(distrosIn(`${said.join("")}\r\nEnd of search: 3 match(es) found.\r\n`)).toEqual([
    "Arch Linux",
    "Ubuntu-24.04",
  ]);
});

test("its shell begins in the folder, or in the home folder of that Linux", () => {
  expect(wslLine("Ubuntu", "C:/Me & Co")).toBe("wsl.exe -d Ubuntu --cd 'C:/Me & Co'");
  expect(wslLine("Ubuntu", undefined)).toBe("wsl.exe -d Ubuntu --cd '~'");
});
