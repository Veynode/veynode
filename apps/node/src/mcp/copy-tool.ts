import type { DiskCopy, Params, SameName } from "@veynode/protocol";
import { posix } from "node:path";
import { z } from "zod";

import type { Ask, Consent, Need } from "./consent";
import type { OtherComputer } from "./other-computer";
import { define, type OwnTool, plainLine } from "./tool";

export const COPY_FILES = "copy_files";
export const WAIT_FOR_COPY = "wait_for_copy";

/** The files of a computer, which gets some from another one by itself and tells every page how far it is. */
export type Files = {
  /** The person's home folder there. */
  home: () => Promise<string>;
  /** Begins, or says which names are there already. */
  get: (copy: Params<"disk/copy">) => Promise<{ same: string[] }>;
  /** How far it is. Undefined: it is not known there. */
  copy: (id: string) => Promise<DiskCopy | undefined>;
  stop: (id: string) => Promise<void>;
};

type User = {
  /** The id of this computer, by which another one gets files from it. Undefined: it is in no account. */
  device: () => string | undefined;
  /** Where the chat works. */
  folder: string;
  own: Files;
  computer: (name: string | undefined) => OtherComputer | undefined;
  consent: () => Consent;
  ask: Ask;
  onlyReads: () => boolean;
  until: (signal: AbortSignal | undefined) => AbortSignal;
  /** So long it may still wait that began then. */
  left: (began: number) => number;
};

const LOOK_MS = 200;
/** The person sees each of them before they say yes. */
const MOST = 50;

export function copyTools(user: User): OwnTool[] {
  return [copyFiles(user), waitForCopy(user)];
}

function copyFiles({ device, folder, own, computer, consent, ask, onlyReads, until, left }: User): OwnTool {
  return define({
    name: COPY_FILES,
    title: "Copy files between computers",
    description:
      "Copies files and folders from this computer to another one of the person's, or from there to here. Name the other " +
      "one in `from` or in `to`. The person sees how far it is, and is asked before where that is needed. It waits up " +
      `to 45 seconds; what takes longer goes on, and ${WAIT_FOR_COPY} waits for the rest.`,
    reads: false,
    input: z.strictObject({
      paths: z
        .array(plainLine(4000))
        .min(1)
        .max(MOST)
        .describe("Here: from the folder of this conversation. Elsewhere: from the person's home folder"),
      from: z.string().optional().describe("The computer they are on. Without it this one"),
      to: z.string().optional().describe("The computer they go to. Without it this one"),
      folder: plainLine(4000).describe("The folder they go into, which has to be there"),
      same: z
        .enum(["skip", "both", "replace"])
        .optional()
        .describe("For names that are there already. Without it you hear of them, and nothing is copied"),
    }),
    run: async ({ paths, from, to, folder: into, same }, { signal }) => {
      const began = Date.now();
      const ends = until(signal);
      const [source, target] = [computer(from), computer(to)];
      if (source?.id === target?.id)
        throw new Error("Both are the same computer. Copy it with a command there, or name the other one");
      if (onlyReads()) throw new Error("This chat only reads, so nothing was copied");
      const id = source ? source.id : device();
      if (id === undefined) throw new Error("This computer is not in the person's account");
      const placed = async (there: OtherComputer | undefined, given: string[]) => {
        const home = await (there?.files ?? own).home();
        return given.map((path) => placeOf(path, home, there ? home : folder));
      };
      const wanted = await placed(source, paths);
      const [goal] = await placed(target, [into]);
      const need = {
        id: JSON.stringify(["copy", id, wanted, target?.id ?? "", goal, same === "replace"]),
        title: `Copy files ${[source && `from ${source.name}`, target && `to ${target.name}`].filter(Boolean).join(" ")}`,
        text:
          `${wanted.map((path) => `    ${path}`).join("\n")}\n\nInto this folder on ${target?.name ?? "this computer"}:\n\n    ${goal}` +
          (same === "replace" ? "\n\nWhat has the same name there goes to the Trash." : ""),
        once: true,
        single: true,
        yes: "Copy",
        ...((await isOpen([source, target]))
          ? {
              always: {
                id: `copies ${source?.id ?? ""} ${target?.id ?? ""} ${same === "replace"}`,
                title: `Copy any files from ${source?.name ?? "here"} to ${target?.name ?? "here"}${same === "replace" ? ", and replace what is there" : ""}`,
              },
              longer: "Always in this direction",
              bypassed: true as const,
            }
          : { once: "always" as const }),
      } satisfies Need;
      await consent().get(ask, need, left(began), ends);
      ends.throwIfAborted();
      const copy = crypto.randomUUID();
      const files = target?.files ?? own;
      const found = await files.get({
        ...{ id: copy, paths: wanted, to: { folder: goal! } },
        ...(source || target ? { from: id } : {}),
        ...(same && { same: same satisfies SameName }),
      });
      if (found.same.length > 0) {
        // Nothing was done with their yes yet.
        if (same !== "replace") consent().keep(need.id);
        return `Nothing was copied: ${found.same.join(", ")} ${found.same.length === 1 ? "is" : "are"} there already. Call it again with \`same\``;
      }
      return await waitFor(files, copy, target, ends, left(began));
    },
  });
}

function waitForCopy({ own, computer, until, left }: User): OwnTool {
  return define({
    name: WAIT_FOR_COPY,
    title: "Wait for a copy",
    description: `Waits up to 45 seconds for a copy of ${COPY_FILES} that was not done, or ends it with \`stop\`.`,
    reads: false,
    input: z.strictObject({
      copy: z.string().describe(`The id that ${COPY_FILES} gave`),
      to: z.string().optional().describe("The same as there"),
      stop: z.boolean().default(false),
    }),
    run: async ({ copy, to, stop }, { signal }) => {
      const target = computer(to);
      const files = target?.files ?? own;
      if (stop) await files.stop(copy);
      return await waitFor(files, copy, target, until(signal), left(Date.now()));
    },
  });
}

/** Whether the person lets agents here do anything there. One that is too old to say so does not. */
async function isOpen(computers: (OtherComputer | undefined)[]): Promise<boolean> {
  const open = await Promise.all(
    computers.map(async (one) => (await one?.commands.isOpen().catch(() => false)) ?? true),
  );
  return open.every(Boolean);
}

/** A whole path, with `/` between its parts as Veynode has it on every system. */
export function placeOf(path: string, home: string, base: string): string {
  const isWindows = /^[a-z]:/i.test(home);
  const plain = (one: string) => (isWindows ? one.replaceAll("\\", "/") : one);
  const given = plain(path);
  if (given === "~" || given.startsWith("~/")) return posix.join(plain(home), given.slice(1));
  const isWhole = given.startsWith("/") || (isWindows && /^[a-z]:\//i.test(given));
  return isWhole ? posix.normalize(given) : posix.join(plain(base), given);
}

/** A stop of the agent's ends the copy, too. */
async function waitFor(
  files: Files,
  id: string,
  target: OtherComputer | undefined,
  signal: AbortSignal,
  ms: number,
): Promise<string> {
  const on = target ? `, \`to\` ${target.name}` : "";
  for (const end = Date.now() + ms; ; await Bun.sleep(LOOK_MS)) {
    if (signal.aborted) {
      await files.stop(id).catch(() => {});
      throw signal.reason;
    }
    const copy = await files.copy(id);
    if (!copy) throw new Error(`There is no copy ${id}${target ? ` on ${target.name}` : ""}`);
    const { is, made, why = "It did not work", done, bytes } = copy;
    if (is === "done") return made.length > 0 ? `Copied. Now there:\n${made.join("\n")}` : "Nothing was left to copy";
    if (is === "failed") throw new Error(why);
    if (is === "stopped") throw new Error("The copy was stopped, and nothing of it is there");
    if (Date.now() < end) continue;
    const far = bytes > 0 ? `, ${Math.floor((done / bytes) * 100)} % of ${bytes} bytes so far` : "";
    return `${is === "waiting" ? "It waits for the other computer" : "It still goes on"}${far}. ${WAIT_FOR_COPY} with \`copy\` ${id}${on} waits for more`;
  }
}
