import type { SecretAsk, SecretPlace } from "@veynode/protocol";
import { z } from "zod";

import type { Terminals } from "../bench/terminals";
import { withSecret } from "../bench/with-secret";
import { define, type OwnTool, plainLine } from "./tool";

export const ASK_SECRET = "ask_secret";
/** How long a command has to ask for the secret it was started for. */
export const PUT_MS = 30_000;

/** The one place a secret goes to, which is settled before the person is asked for it. */
export type SecretTarget = {
  place: SecretPlace;
  /** Puts it there, once. Says where it is then, as the person would, or fails with why it is not there. */
  put: (secret: string, signal: AbortSignal) => Promise<string>;
};

/** What the person gave for a command, and the terminal it ran in last. Only in memory, and only for that very command. */
export type GivenSecrets = Map<string, { secret: string; tabId: string }>;

/** What a session has for that. `field`: a field on the screen, by its ref. */
export type SecretPlaces = {
  given: GivenSecrets;
  terminals: Pick<Terminals, "asks" | "enter" | "enterInto" | "mustTakeSecrets" | "dropIdle">;
  titleOf: (tabId: string) => string;
  field?: ((ref: string) => Promise<SecretTarget>) | undefined;
};

const input = z.object({
  what: plainLine(100).describe("What it is, in a few words: Password of the test database"),
  reason: plainLine(300).describe(
    "What for, in up to eight words: To run the migration. The card itself says where it goes",
  ),
  tab: z.string().optional().describe("A terminal tab where something waits for it now, from list_tabs"),
  command: plainLine(1000)
    .optional()
    .describe(
      "One line that needs it. It is started in a new terminal once they have given it. Alone: it asks for it without " +
        "showing it, such as sudo or ssh. Put all in it that needs the password: your own commands do not get it",
    ),
  variable: z
    .string()
    .regex(/^[A-Za-z_][A-Za-z0-9_]{0,99}$/)
    .optional()
    .describe(
      "With `command`, one that does not ask but reads it from this environment variable: OPENAI_API_KEY for bun test. " +
        "Only that command has it. The very same one starts again without asking them, until Veynode restarts",
    ),
  anew: z.boolean().optional().describe("Ask them again for such a command, as what they gave was wrong"),
  ref: z
    .string()
    .optional()
    .describe(
      "A field on the screen of this computer that hides what is in it, from computer_look. It takes the place of what " +
        "is there",
    ),
});

/** The agent says where a secret goes and never gets it: neither the secret nor something that stands for it. */
export function askSecretTool(
  places: SecretPlaces,
  ask: (secret: Omit<SecretAsk, "place">, target: SecretTarget) => void,
): OwnTool {
  return define({
    name: ASK_SECRET,
    title: "Ask the person for a secret",
    description:
      "Asks the person for a password, a key or a token that you need and do not get to see. They write it into a card in " +
      "the conversation, which says where it goes, and Veynode puts it there, once. Say one place: `tab`, " +
      `${places.field ? "`command` or `ref`" : "or `command`"}. The command must not print it or write it to a file. ` +
      "It does not wait for them. End your turn after it: their next message says whether it is there.",
    reads: false,
    // What can never be is not offered.
    input: places.field ? input : input.omit({ ref: true }),
    run: async ({ what, reason, anew, ...where }) => {
      const again = anew ? undefined : await startedAgain(where, places);
      if (again) return again;
      ask({ what, reason }, await targetOf(where, places));
      const asked = "The person is asked now. End your turn: you go on by yourself when they have answered";
      const isTyped = where.tab !== undefined || where.command !== undefined;
      return isTyped ? `${asked}. Then read_terminal has what came of it, and list_tabs the id of the tab` : asked;
    },
  });
}

type Where = Partial<Record<"tab" | "command" | "ref" | "variable", string | undefined>>;

function targetOf({ tab, command, ref, variable }: Where, places: SecretPlaces): Promise<SecretTarget> {
  if ([tab, command, ref].filter((one) => one !== undefined).length !== 1)
    throw new Error(`Say one place: tab${places.field ? ", command or ref" : " or command"}`);
  if (variable !== undefined && command === undefined) throw new Error("Only a command gets it in a variable");
  if (tab !== undefined) return waitingIn(tab, places);
  if (command !== undefined) return startedWith(command, variable, places);
  return places.field!(ref!);
}

async function waitingIn(tabId: string, { terminals, titleOf }: SecretPlaces): Promise<SecretTarget> {
  const title = titleOf(tabId);
  const asked = await terminals.asks(tabId);
  if (!asked) throw new Error("Nothing in this terminal waits for something it does not show");
  return {
    place: { kind: "terminal", tabId, title, asks: asked.lines },
    put: async (secret) => {
      await terminals.enter(tabId, secret, asked.askedAt);
      return `It is typed into ${title}`;
    },
  };
}

const keyOf = (command: string, variable: string): string => `${variable} ${command}`;

async function startedWith(
  command: string,
  variable: string | undefined,
  { given, terminals, titleOf }: SecretPlaces,
): Promise<SecretTarget> {
  // Now, not when the person has given it.
  await terminals.mustTakeSecrets();
  return {
    place: { kind: "command", command, variable },
    put: async (secret, signal) => {
      if (variable !== undefined) {
        const tabId = await terminals.enterInto(withSecret(command, variable), secret, signal);
        given.set(keyOf(command, variable), { secret, tabId });
        return `The command is started in ${titleOf(tabId)}, with it in ${variable}`;
      }
      const tabId = await terminals.enterInto(command, secret, signal);
      return `The command is started in ${titleOf(tabId)}, and it is typed in there`;
    },
  };
}

/** Starts a command anew that the person gave a secret for. Undefined: they have to be asked. */
async function startedAgain({ command, variable }: Where, places: SecretPlaces): Promise<string | undefined> {
  const { given, terminals } = places;
  if (command === undefined || variable === undefined) return undefined;
  const before = given.get(keyOf(command, variable));
  if (!before) return undefined;
  const { put } = await startedWith(command, variable, places);
  const went = await put(before.secret, AbortSignal.timeout(PUT_MS));
  // Or there would be one more with each time.
  await terminals.dropIdle(before.tabId).catch(() => {});
  return `${went}, which they gave before. read_terminal has what comes of it, and list_tabs the id of the tab`;
}
