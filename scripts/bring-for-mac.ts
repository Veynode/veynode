/**
 * What only a Mac has beside the node: the two programs that hold the permissions, for computer use and the desktop and
 * for all else, the one that knows the displays, the one that drags files, the one that records a window, the one that knows the apps and the one through which a page speaks.
 *
 * With `VEYNODE_SIGN_IDENTITY`, a "Developer ID Application" certificate in the keychain, it signs them all and the node.
 */
import { rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { buildDisplays } from "./build-displays";
import { buildFileDrag } from "./build-file-drag";
import { buildHolders } from "./build-holder";
import { buildMacApps } from "./build-mac-apps";
import { buildMacIcon } from "./build-mac-icon";
import { buildNotices } from "./build-notices";
import { buildVoice } from "./build-voice";
import { buildWindowVideo } from "./build-window-video";

/** After all else is in `dist`, as it signs that too. */
export async function bringForMac(dist: string): Promise<void> {
  const identity = process.env.VEYNODE_SIGN_IDENTITY;
  await buildHolders(join(dist, "holder"), identity);
  await buildNotices(join(dist, "holder/notices"), identity);
  // Of the window: see build-window.ts.
  await buildMacIcon(join(dist, "icon.icns"), dist);
  await buildDisplays(join(dist, "displays"), identity);
  await buildFileDrag(join(dist, "file-drag"), identity);
  await buildVoice(join(dist, "voice"), identity);
  await buildWindowVideo(join(dist, "window-video"), identity);
  await buildMacApps(join(dist, "mac-apps"), identity);
  if (!identity) return;
  // Bun compiles while it runs, which macOS otherwise forbids a signed program.
  const entitlements = join(tmpdir(), `veynode-${process.pid}.plist`);
  const may = ["allow-jit", "allow-unsigned-executable-memory", "disable-library-validation"];
  writeFileSync(
    entitlements,
    `<?xml version="1.0" encoding="UTF-8"?><plist version="1.0"><dict>${may
      .map((name) => `<key>com.apple.security.cs.${name}</key><true/>`)
      .join("")}</dict></plist>`,
  );
  const sign = (path: string, ...more: string[]) =>
    // Only Apple's time makes it good for notarization. A signature of nobody's cannot have it.
    Bun.$`codesign --force --options runtime ${identity === "-" ? "--timestamp=none" : "--timestamp"} --sign ${identity} ${more} ${join(dist, path)}`.quiet();
  await sign("computer/agent-desktop-macos-helper");
  await sign("computer/agent-desktop");
  await sign("browser/agent-browser");
  await sign("screen-relay/relay-engine");
  await sign("direct/node_datachannel.node");
  await sign("veynode", "--entitlements", entitlements);
  rmSync(entitlements);
}
