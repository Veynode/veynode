import { answerOf, find, withSearchPath } from "../programs";

/** Set while Git runs one of its hooks, which may have started this node. They would turn it to that repository. */
const OF_A_HOOK = { GIT_DIR: undefined, GIT_WORK_TREE: undefined, GIT_INDEX_FILE: undefined };

/** Asks Git something in this folder. Undefined where there is none, or it does not answer in time. */
export async function askGit(
  folder: string,
  args: string[],
  { env, input, ms }: { env?: Record<string, string> | undefined; input?: string | undefined; ms: number },
): ReturnType<typeof answerOf> {
  const program = find("git");
  if (!program) return undefined;
  const all = { ...withSearchPath(process.env), ...OF_A_HOOK, ...env };
  return await answerOf([program, ...args], all, ms, { cwd: folder, ...(input !== undefined && { input }) });
}

export const linesOf = (text = ""): string[] => text.split("\n").filter(Boolean);
