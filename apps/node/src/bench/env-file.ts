import { readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";

/**
 * The value of that name in a file of settings such as `.env` now, where a secret was put in a chat of before. Undefined:
 * it cannot be read there.
 */
export function readFromEnvFile(folder: string, path: string, name: string): string | undefined {
  const at = resolve(folder, path);
  try {
    // Not a pipe, as some keepers of passwords make one: that asks the person.
    return statSync(at).isFile() ? variableIn(readFileSync(at, "utf8"), name) : undefined;
  } catch {
    return undefined;
  }
}

/** What stands under this name in the text of such a file, without its quotes. */
export function variableIn(text: string, name: string): string | undefined {
  // Of several the last one counts.
  const isIt = new RegExp(`^\\s*(?:export\\s+)?${name}\\s*=\\s*(.*)$`);
  const value = isIt.exec(text.split(/\r?\n/).findLast((line) => isIt.test(line)) ?? "")?.[1];
  return value && (/^(["'`])(.*?)\1/.exec(value)?.[2] ?? value.replace(/\s+#.*$/, "").trim());
}
