import type { Size } from "@veynode/protocol";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { answerOf } from "../programs";
import { shownOf } from "./picture-copy";

/** What no page can show, but the Finder does. Of anything else the program may never answer. */
const DRAWN =
  /\.(ai|arw|cr[23]|dng|docx?|epub|eps|hei[cf]|key|nef|numbers|odt|otf|pages|pdf|pptx?|psd|raf|rtf|tiff?|tt[cf]|usdz|xlsx?)$/i;
const DRAWS_MS = 8000;

/** Its first page as a Mac itself draws it for a quick look. Undefined: there is none, or this is no Mac. */
export async function systemLook(path: string, within: Size) {
  if (process.platform !== "darwin" || !DRAWN.test(path)) return undefined;
  const folder = await mkdtemp(join(tmpdir(), "veynode-look-"));
  try {
    const size = String(Math.max(within.width, within.height));
    await answerOf(["/usr/bin/qlmanage", "-t", "-s", size, "-o", folder, path], process.env, DRAWS_MS);
    const [made] = await readdir(folder);
    if (made === undefined) return undefined;
    const picture = await shownOf("image/png", await readFile(join(folder, made)), within);
    return typeof picture === "string" ? undefined : picture;
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}
