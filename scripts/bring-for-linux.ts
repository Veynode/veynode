/** What only a computer with Linux has beside the node: the programs that hear both Ctrl keys and drag files. */
import { join } from "node:path";

import { buildFileDragForLinux } from "./build-file-drag-linux";
import { buildWindowKeys } from "./build-window-keys";

/** `kind`: linux-x64 or linux-arm64. */
export async function bringForLinux(dist: string, kind: string): Promise<void> {
  await buildWindowKeys(join(dist, "window-keys"), kind);
  await buildFileDragForLinux(join(dist, "file-drag"), kind);
}
