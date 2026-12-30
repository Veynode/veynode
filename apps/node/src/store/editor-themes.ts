import type { EditorTheme, EditorThemeFile } from "@veynode/protocol";
import { mkdir, readdir, stat } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";

/** The largest that people have are some 100 KB. */
const MOST_BYTES = 2_000_000;
const ENDS = ".json";

const theme = z.object({
  type: z.string().optional().catch(undefined),
  include: z.string().optional().catch(undefined),
  // One can be null there, which is VS Code's own.
  colors: z.record(z.string(), z.unknown()).default({}),
  tokenColors: z.union([z.array(z.looseObject({})), z.string()]).default([]),
});

/** As people get it from VS Code: with comments, and with a comma after the last one. */
export function readTheme(text: string): EditorTheme {
  let said: unknown;
  try {
    said = Bun.JSONC.parse(text.replace(/^\uFEFF/, ""));
  } catch (error) {
    throw new Error(`Not valid JSON: ${(error as Error).message}`, { cause: error });
  }
  const { data } = theme.safeParse(said);
  if (!data) throw new Error("This is not a VS Code theme");
  const { type, include, tokenColors } = data;
  if (include !== undefined) throw new Error(`It is only a part: the rest is in ${include}`);
  if (typeof tokenColors === "string") throw new Error(`Its colors are in another file: ${tokenColors}`);
  const colors = Object.fromEntries(
    Object.entries(data.colors).filter((one): one is [string, string] => typeof one[1] === "string"),
  );
  if (tokenColors.length === 0) throw new Error("It has no tokenColors");
  const isLight =
    type === undefined
      ? isBright(colors["editor.background"])
      : type === "light" || type === "hcLight" || type === "vs";
  return { type: isLight ? "light" : "dark", colors, tokenColors };
}

/** In VS Code the extension says which it is, and not always the theme. */
function isBright(color = ""): boolean {
  const digits = /^#([\da-f]{3,8})$/i.exec(color)?.[1];
  if (!digits) return false;
  const wide = digits.length < 6 ? digits.replaceAll(/./g, "$&$&") : digits;
  const [r, g, b] = [0, 2, 4].map((at) => Number.parseInt(wide.slice(at, at + 2), 16)) as [number, number, number];
  return 0.299 * r + 0.587 * g + 0.114 * b > 128;
}

/** The person's own themes for files: each is a file in this folder, and is called as that is. */
export class EditorThemes {
  readonly #folder: string;

  constructor(home: string) {
    this.#folder = join(home, "themes");
  }

  /** Makes the folder too: then it is there to put one in. */
  async list(): Promise<{ folder: string; themes: EditorThemeFile[] }> {
    await mkdir(this.#folder, { recursive: true });
    const themes = await Promise.all(
      (await this.#names()).map(async (name): Promise<EditorThemeFile | undefined> => {
        const { mtimeMs: changed } = await stat(this.#fileOf(name)).catch(() => ({ mtimeMs: undefined }));
        // It has just gone, or is a link to nowhere.
        if (changed === undefined) return undefined;
        const problem = await this.read(name).then(
          () => undefined,
          (error: Error) => error.message,
        );
        return { name, changed, ...(problem !== undefined && { problem }) };
      }),
    );
    return { folder: this.#folder, themes: themes.filter((one) => one !== undefined) };
  }

  async read(name: string): Promise<EditorTheme> {
    // Only by a name that is in the folder: another one could lead out of it.
    if (!(await this.#names()).includes(name)) throw new Error(`There is no theme ${name}`);
    const file = Bun.file(this.#fileOf(name));
    if (file.size > MOST_BYTES) throw new Error("This file is too large for a theme");
    return readTheme(await file.text());
  }

  #fileOf(name: string): string {
    return join(this.#folder, name + ENDS);
  }

  async #names(): Promise<string[]> {
    const files = await readdir(this.#folder).catch(() => []);
    return files
      .filter((file) => file.endsWith(ENDS) && !file.startsWith("."))
      .map((file) => file.slice(0, -ENDS.length))
      .toSorted((a, b) => a.localeCompare(b));
  }
}
