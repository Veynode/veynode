import { expect, test } from "bun:test";

import { gioApps, macApps } from "./open-with";

test("the usual app of a Mac comes first, and one that is there twice once", () => {
  const paths = ["/Applications/Zed.app", "/Applications/Acorn.app", "/Volumes/x/Zed.app", "/Applications/Preview.app"];
  expect(macApps({ usual: "/Applications/Zed.app", paths }).map(({ name, isDefault }) => [name, isDefault])).toEqual([
    ["Zed", true],
    ["Acorn", undefined],
    ["Preview", undefined],
  ]);
});

test("reads what gio says of a type", () => {
  const said = `Default application for “text/plain”: org.gnome.TextEditor.desktop
Registered applications:
\tvim.desktop
\torg.gnome.TextEditor.desktop
Recommended applications:
\tvim.desktop
`;
  expect(gioApps(said)).toEqual({
    usual: "org.gnome.TextEditor.desktop",
    ids: ["org.gnome.TextEditor.desktop", "vim.desktop"],
  });
});
