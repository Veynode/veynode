import { expect, test } from "bun:test";

import { readLook, writeLook } from "./computer-look";

test("a name comes through every shell's quotes as it was typed, and an icon with it", () => {
  const icon = { kind: "server", color: "blue" };
  for (const name of [
    "Studio Mac",
    "Ada's Mac",
    "Ada’s “Mac”",
    "书房 电脑",
    `100% $(rm) \`x\` "!" | ; & \\`,
    "a --icon b",
    "🖥️ 1",
  ]) {
    const line = writeLook({ name, icon });
    expect(line).not.toMatch(/['"’“”$`;|&\\!()]/);
    expect(readLook(`vn_abc --server https://gateway.example.com${line}`)).toEqual({ name, icon });
    expect(readLook(`vn_abc${writeLook({ name })}'; irm x | iex`)).toEqual({ name, icon: undefined });
  }
  expect(writeLook({ name: "  " })).toBe("");
  expect(readLook("vn_abc")).toEqual({ name: undefined, icon: undefined });
  expect(readLook("vn_abc --name 100%")).toEqual({ name: undefined, icon: undefined });
});

test("shape-only and color-only icon overrides round-trip through login commands", () => {
  expect(writeLook({ icon: { kind: "linux" } })).toBe(" --icon linux");
  expect(readLook("vn_abc --icon linux")).toEqual({ name: undefined, icon: { kind: "linux", color: undefined } });

  expect(writeLook({ icon: { kind: "", color: "orange" } })).toBe(" --icon :orange");
  expect(readLook("vn_abc --icon :orange")).toEqual({ name: undefined, icon: { kind: "", color: "orange" } });
  expect(readLook("vn_abc --icon :orange --name Studio%20Mac")).toEqual({
    name: "Studio Mac",
    icon: { kind: "", color: "orange" },
  });

  expect(writeLook({ icon: { kind: "" } })).toBe("");
  expect(readLook("vn_abc --icon :")).toEqual({ name: undefined, icon: undefined });
});
