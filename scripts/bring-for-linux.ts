/** What only a computer with Linux has beside the node: the program that hears both Ctrl keys. */
import { join } from "node:path";

import { buildWindowKeys } from "./build-window-keys";

/** `kind`: linux-x64 or linux-arm64. */
export async function bringForLinux(dist: string, kind: string): Promise<void> {
  await buildWindowKeys(join(dist, "window-keys"), kind);
}
