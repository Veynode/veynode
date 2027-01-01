import { withoutSecrets } from "@veynode/protocol";

import type { Hand } from "../bench/web/act";

const fileSize = (bytes: number): string =>
  bytes < 1e6 ? `${Math.ceil(bytes / 1e3)} KB` : `${(bytes / 1e6).toFixed(1)} MB`;

/** What a page did that nobody asked for, in lines: windows, and files. Waits so long for those that are coming. */
export async function cameOf(hand: Pick<Hand, "came" | "files">, ms: number): Promise<string[]> {
  const files = await hand.files(ms);
  const { windows, files: wantsFile } = hand.came;
  return [
    ...[...new Set(windows)].map((one) => `It opened a window: ${withoutSecrets(one)}. open_page has it in a tab`),
    ...(wantsFile ? ["It asked for a file: agent_browser gives it one, with upload, a selector and the path"] : []),
    ...files.map((file) => {
      const name = JSON.stringify(file.name);
      if (file.state === "theirs") return `The browser downloads ${name} for the person, and not for you`;
      if (file.state === "here") return `It downloaded ${name} (${fileSize(file.received)}): ${file.path}`;
      if (file.state === "failed") return `${name} could not be downloaded`;
      if (file.state === "large") return `${name} is too large to be downloaded here`;
      return `${name} is still coming, ${fileSize(file.received)} so far: wait with use_page, which says then where it is`;
    }),
  ];
}
