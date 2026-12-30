import { expect, test } from "bun:test";

import { aptLine, missingIn } from "./libraries";

test("names every library that is missing, each once", () => {
  const listed = "\tlibdl.so.2 => /lib/libdl.so.2 (0x1)\n\tlibglib-2.0.so.0 => not found\n\tlibnss3.so => not found\n";
  expect(missingIn(listed, "libglib-2.0.so.0")).toEqual(["libglib-2.0.so.0", "libnss3.so"]);
  expect(missingIn("\tnot a dynamic executable\n", "libnss3.so")).toEqual(["libnss3.so"]);
});

test("asks apt for the names that this system has", () => {
  expect(aptLine(["libc6:arm64.list", "libssl3:arm64.list"])).toEndWith(" libgtk-3-0 libnss3 libasound2 libgbm1");
  expect(aptLine(["libssl3t64:arm64.list"])).toEndWith(" libgtk-3-0t64 libnss3 libasound2t64 libgbm1");
});
