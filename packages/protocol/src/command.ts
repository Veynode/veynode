import { z } from "zod";

/** What an agent can press in a terminal of its own. */
export const commandKey = z.enum(["ctrl_c", "ctrl_d", "enter", "escape", "tab", "space", "up", "down"]);
export type CommandKey = z.infer<typeof commandKey>;

/**
 * How a command of an agent's is doing in a terminal of its own, after it was waited for. `runs`: it goes on. `asks`: it
 * seems to wait for an answer. `secret`: for one that it does not show, such as a password. `gone`: the terminals ended,
 * and it with them. `output`: what it has printed since the agent heard of it last, or the end of that (`isCut`).
 */
export type CommandSaid = {
  terminal: string;
  title: string;
  state: "runs" | "asks" | "secret" | "over" | "gone";
  code?: number | undefined;
  output: string;
  isCut?: true;
  /** A program has the whole screen. What it shows there is not in `output`. */
  fullScreen?: true;
};
