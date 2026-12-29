/**
 * How a project comes to a computer that does not have it, from another one of the person's. The computer it comes to does
 * the work, so it goes on without any page, and once that other one is back.
 */
export type Setup = {
  /** Of this one time. */
  id: string;
  /** What the project is called. */
  project: string;
  /** Its folder on the computer it comes to, an absolute path. */
  folder: string;
  /** What these two are called. `to`: undefined where the chat is on that one. */
  from: string;
  to?: string | undefined;
  /** `waiting`: for `from`, which is offline. `stopped`: by the person, who can go on with it. */
  is: "going" | "waiting" | "failed" | "stopped" | "done";
  /** Those it has, in their order. */
  steps: { kind: SetupStep; is: "next" | "going" | "done" | "failed" | "skipped" }[];
  /** Of the project, once that is known, and how many of them are there. */
  bytes?: number | undefined;
  arrived?: number | undefined;
  /** What gets its dependencies. */
  command?: string | undefined;
  why?: SetupFailure | undefined;
  /** What could not come along, in words. */
  left?: string[] | undefined;
  startedAt: number;
  endedAt?: number | undefined;
};

export type SetupStep = "project" | "env" | "install";

export type SetupFailure =
  /** `missing`: the program that is not there. `said`: the last line of what it printed. */
  | { kind: "install"; missing?: string | undefined; said?: string | undefined }
  /** `canInstall`: macOS has it, and asks on its screen. `installing`: it was asked to, and this goes on by itself. */
  | { kind: "git"; canInstall?: true | undefined; installing?: true | undefined }
  /** In bytes. */
  | { kind: "room"; needs: number; free: number }
  | { kind: "other"; words: string };

/** What a list says of a chat that waits for its project. */
export type SettingUpNow = { project: string; is: Exclude<Setup["is"], "done"> };

/** A project as the computer that has it tells of it. */
export type ProjectAbout = {
  name: string;
  /** Where it is there: its folder, and in that the one that was asked about, empty at the top. */
  path: string;
  within: string;
  roots: string[];
  /** The same in the home folder. Undefined: it is elsewhere. */
  fromHome?: string | undefined;
  /** About so much comes over the line. */
  bytes: number;
  /** So many files with changes that are not committed, new ones too. */
  changes: number;
  /** The files such as `.env` that Git ignores. */
  env: string[];
  installs?: string | undefined;
};

/** Where a project would come. `free`: the room there, in bytes. */
export type ProjectPlace = { folder: string; free: number; hasGit: boolean };

/**
 * A repository that was packed into a file (`project/pack`), and what is not in that. `head`: the last commit, on
 * `branch` or on none. `changes`: a commit on top of that has what was not committed. `size`: of the files once they are
 * laid out.
 */
export type PackedProject = {
  path: string;
  version: string;
  bytes: number;
  size: number;
  head: string;
  branch: string;
  changes?: string | undefined;
  /** How Git names its commits: `sha1` or `sha256`. */
  format: string;
  /** Where its history was cut off. */
  shallow: string[];
  /** Settings of the repository, by their names: its remotes without passwords, and what its branches follow. */
  config: [name: string, value: string][];
  /** The branch each remote begins with, by the name of the remote. */
  heads: Record<string, string>;
  /** What Git is not to look at there, beside `.gitignore`. */
  exclude?: string | undefined;
  left: string[];
};
