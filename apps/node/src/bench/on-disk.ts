import { lstat } from "node:fs/promises";
import { isAbsolute, relative, resolve, sep } from "node:path";

/** What all that works with files anywhere on the disk needs. */

export const codeOf = (error: unknown) => (error as NodeJS.ErrnoException | undefined)?.code ?? "";

/** Why the system did not do it, for the person. */
const REFUSED: Record<string, string> = {
  EACCES: "You may not change this",
  EPERM: "You may not change this",
  EROFS: "This disk can only be read",
  ENOENT: "This is not there any more",
  ENOSPC: "The disk is full",
  ENAMETOOLONG: "This name is too long",
  // Such as from Linux, where large and small letters are not the same.
  EXDEV: "This is on another disk",
  EEXIST: "Two of these have the same name here",
};
export function refused(error: unknown, name: string): Error {
  const why = REFUSED[codeOf(error)];
  return why ? new Error(`${why}. ${name}`, { cause: error }) : (error as Error);
}

/** From the root on, whoever asks. */
export function rooted(path: string): string {
  if (!isAbsolute(path)) throw new Error("This is not a whole path");
  return resolve(path);
}

export const isThere = async (path: string) => (await lstat(path).catch(() => undefined)) !== undefined;

/** Whether a folder is one of these, or in one. */
export const isWithin = (folder: string, paths: string[]): boolean =>
  paths.some((path) => {
    const way = relative(rooted(path), rooted(folder));
    return way === "" || (way !== ".." && !way.startsWith(`..${sep}`) && !isAbsolute(way));
  });
