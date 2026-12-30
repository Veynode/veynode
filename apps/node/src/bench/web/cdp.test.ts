import { expect, test } from "bun:test";

import { isWindows } from "../../programs";
import { BrowserProcess } from "./cdp";

test.skipIf(isWindows)("says why a browser did not start, also when it says so after its end", async () => {
  // What it leaves behind has its errors open, and writes there once the browser itself has ended.
  const late = "(sleep 0.1; echo 'Running as root without --no-sandbox is not supported' >&2) & exit 1";
  const browser = new BrowserProcess(
    ["/bin/sh", "-c", late],
    () => {},
    () => {},
  );
  await expect(browser.start()).rejects.toThrow("does not run as root");
});
