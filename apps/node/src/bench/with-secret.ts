import { basename } from "node:path";

import { isWindows, quoted, shell } from "../programs";

/** Asks for it without showing it, as `sudo` does, and becomes the command. `$0`: the shell, `$1`: the name. */
const ASK =
  'printf "Secret for %s: " "$1"; stty -echo; IFS= read -r "$1"; stty echo; echo; export "$1"; exec "$0" -c "$2"';

/**
 * A line for a terminal that asks for a secret, and runs a command with it in this variable. Only that command has it:
 * it is not in the line, which a shell keeps and `ps` shows, and not in the shell that stays.
 */
export function withSecret(command: string, name: string, program = shell()): string {
  if (!isWindows) return `sh -c '${ASK}' ${quoted(program)} ${name} ${word(command, basename(program) === "fish")}`;
  const ask = `[Net.NetworkCredential]::new('', (Read-Host -AsSecureString 'Secret for ${name}')).Password`;
  const run = `Invoke-Expression ${quoted(command)}`;
  return `& { $old = $env:${name}; $env:${name} = ${ask}; try { ${run} } finally { $env:${name} = $old } }`;
}

/** In fish a backslash also means something between single quotes. */
const word = (text: string, isFish: boolean): string => quoted(isFish ? text.replaceAll("\\", "\\\\") : text);
