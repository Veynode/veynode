import { expect, test } from "bun:test";

import { AS_ADMIN } from "./microphone-driver";

test.skipIf(process.platform !== "darwin")("macOS runs the command it is given", () => {
  // Without the rights, as nobody is there to type the password.
  const script = AS_ADMIN.replace(" with administrator privileges", "");
  const ran = Bun.spawnSync(["/usr/bin/osascript", "-e", script, "/bin/echo 'a b' && { /bin/echo c; }", "Why"]);
  expect(ran.stderr.toString()).toBe("");
  expect(
    ran.stdout
      .toString()
      .trim()
      .split(/[\r\n]+/),
  ).toEqual(["a b", "c"]);
});
