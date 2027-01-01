import { type Allowed, commandKey, type CommandSaid } from "@veynode/protocol";
import { z } from "zod";

import type { OwnCommands, Started } from "../bench/own-commands";
import { Allowances } from "./allowances";
import { STOPPED } from "./computer";
import { type Ask, Consent, DECLINED, left, type Need } from "./consent";
import { copyTools, type Files } from "./copy-tool";
import { computerCalled, type OtherComputer } from "./other-computer";
import { define, type OwnTool, plainLine } from "./tool";

export const RUN_IN_TERMINAL = "run_in_terminal";
export const USE_TERMINAL = "use_terminal";

/** Where the chat finds how the command is, beside the words for the agent (`OwnCalls`). */
export const COMMAND_SAID = "veynode/command";

/** How an agent may call this computer, where its name says nothing. */
const HERE = "this one";
/** So long a command is waited for at least, however long the person took to allow it. */
const LEAST_MS = 5_000;

export const COMMAND_INSTRUCTIONS = `For a command on another computer of the person's, or one that asks something, \
${RUN_IN_TERMINAL} has a terminal of yours.`;

/** The tab beside the chat where such a command is. */
export const tabOfCommand = (terminal: string, isElsewhere: boolean): string =>
  isElsewhere ? `far-${terminal}` : terminal;

/** What `COMMAND_SAID` holds. `tab`: as above. */
export type CommandShown = CommandSaid & { tab: string };

type User = {
  sessionId: string;
  /** Those of this computer. */
  own: Pick<OwnCommands, "start" | "use">;
  /** For copies between this computer and those. `device`: the id of this one, `folder`: where the chat works. */
  files: { own: Files; device: () => string | undefined; folder: string };
  others: () => OtherComputer[];
  ask: Ask;
  /** Whether the person lets the agent do all without a question now. */
  isBypassed: () => boolean;
  /** Whether its own program decides for them now, and has let this call pass. */
  isAuto: () => boolean;
  /** Whether the agent is to change nothing now. */
  onlyReads: () => boolean;
  /** One has begun in this terminal. */
  onStarted: (started: Started, there: OtherComputer | undefined) => void;
  /** What they always allow it is another now. */
  onAllowed: () => void;
};

/**
 * Commands of the agent of one chat in terminals of its own, here and on the person's other computers. Its own program
 * asks nothing about these two tools: the person is asked here, with the whole command.
 */
export class CommandTools {
  readonly #user: User;
  /** Another one after each stop. */
  #consent: Consent;
  /** For computers that are closed to this. A no holds until the person writes again. */
  readonly #openings = new Consent();
  #ending = new AbortController();

  constructor(user: User) {
    this.#user = user;
    this.#consent = this.#newConsent();
  }

  tools(): OwnTool[] {
    const { files, ask, onlyReads } = this.#user;
    return [
      this.#run(),
      this.#use(),
      ...copyTools({
        ...{ ...files, ask, onlyReads, left },
        computer: (name) => this.computer(name),
        consent: () => this.#consent,
        until: (signal) => this.until(signal),
      }),
    ];
  }

  /** What the person always allows the agent, until it is stopped. */
  get allowed(): Allowed[] {
    return this.#consent.allowed;
  }

  disallow(id: string): void {
    this.#consent.takeBack(id);
  }

  /** The turn is over. */
  release(): void {
    this.#consent.release();
  }

  /** The person has said something new. */
  forgive(): void {
    this.#consent.forgive();
    this.#openings.forgive();
  }

  /** What the agent waits for now ends, as with Ctrl+C. What goes on by itself does so. */
  interrupt(): void {
    this.#ending.abort(new Error(STOPPED));
    this.#ending = new AbortController();
    this.release();
  }

  /** The person wants it to end. */
  stop(): void {
    const { length } = this.allowed;
    this.interrupt();
    this.#consent = this.#newConsent();
    if (length > 0) this.#user.onAllowed();
  }

  #newConsent(): Consent {
    const consent = new Consent(new Allowances(this.#user.onAllowed));
    consent.isBypassed = this.#user.isBypassed;
    consent.isAuto = this.#user.isAuto;
    return consent;
  }

  #run(): OwnTool {
    return define({
      name: RUN_IN_TERMINAL,
      title: "Run in a terminal",
      description:
        "Runs a command in a terminal of your own, in a tab that the person can watch: on another `computer` of theirs, or " +
        "here when it asks something, needs a terminal, or they want to see it. For all else use your own shell. Each " +
        "starts anew: no folder or variable stays from the one before, and what it leaves in the background ends with it. " +
        `It waits up to 45 seconds; one that goes on then does so, and ${USE_TERMINAL} waits for the rest. It asks the ` +
        "person where that is needed.",
      reads: false,
      input: z.strictObject({
        command: plainLine(4000).describe("One line, for the shell of that computer"),
        folder: plainLine(1000)
          .optional()
          .describe("Here: from the folder of this conversation. Elsewhere: from the person's home folder"),
        computer: z.string().optional(),
      }),
      run: async ({ command, folder, computer }, { signal }) => {
        const began = Date.now();
        const ends = this.until(signal);
        const there = this.computer(computer);
        if (this.#user.onlyReads()) throw new Error("This chat only reads, and a command may change something");
        if (there) await this.opened(there, began, ends);
        const id = JSON.stringify(["command", there?.id ?? "", folder ?? "", command]);
        const place = [folder && `In ${inCode(folder)}`, there && `on ${there.name}`].filter(Boolean).join(" ");
        const need = {
          id,
          title: `Run a command${on(there)}`,
          text: `${place && `${place[0]!.toUpperCase()}${place.slice(1)}:\n\n`}${fenced(command)}`,
          once: true,
          single: true,
          yes: "Run",
          longer: "Always this command",
          always: { id, title: `${command}${folder ? ` in ${folder}` : ""}${on(there)}` },
          ...this.#unasked(there),
        } satisfies Need;
        await this.#consent.get(this.#user.ask, need, left(began), ends);
        ends.throwIfAborted();
        const commands = this.#at(there);
        const started = await commands.start(command, folder, ends);
        this.#user.onStarted(started, there);
        const waiting = { signal: ends, ms: Math.max(left(began), LEAST_MS) };
        return told(await commands.use(started.terminal, {}, waiting), there);
      },
    });
  }

  #use(): OwnTool {
    return define({
      name: USE_TERMINAL,
      title: "Use its terminal",
      description:
        `Goes on with a command of ${RUN_IN_TERMINAL}: types \`text\` with Return after it, or presses a \`key\`, and waits up to ` +
        "45 seconds for what comes. Without both it only waits. Gives what was printed since you heard of it last. Never " +
        "type a password, a key or a token.",
      reads: false,
      input: z.strictObject({
        terminal: z.string().describe(`The id that ${RUN_IN_TERMINAL} gave`),
        computer: z.string().optional().describe("The same as there"),
        text: plainLine(4000).optional(),
        key: commandKey.optional(),
      }),
      run: async ({ terminal, computer, text, key }, { signal }) => {
        const began = Date.now();
        const ends = this.until(signal);
        const there = this.computer(computer);
        // To wait, or to end what it has begun, needs nobody's word.
        if (text !== undefined || (key !== undefined && key !== "ctrl_c")) {
          if (this.#user.onlyReads()) throw new Error("This chat only reads, so nothing was typed");
          const typed = [text, key].filter((one) => one !== undefined).join(", then ");
          const need = {
            id: JSON.stringify(["type", there?.id ?? "", terminal, text ?? null, key ?? null]),
            title: `Type into its terminal${on(there)}`,
            text: fenced(typed),
            once: "always",
            single: true,
            yes: "Type",
            ...this.#unasked(there),
          } satisfies Need;
          await this.#consent.get(this.#user.ask, need, left(began), ends);
          ends.throwIfAborted();
        }
        const waiting = { signal: ends, ms: Math.max(left(began), LEAST_MS) };
        return told(await this.#at(there).use(terminal, { text, key }, waiting), there);
      },
    });
  }

  /** When nobody is asked. The check that an agent makes by itself knows nothing of other computers. */
  #unasked(there: OtherComputer | undefined): Pick<Need, "bypassed" | "auto"> {
    return { bypassed: true, ...(!there && { auto: true }) };
  }

  /** Ends when the person has stopped the agent, or it has given the call up. */
  until(signal: AbortSignal | undefined): AbortSignal {
    return AbortSignal.any([this.#ending.signal, ...(signal ? [signal] : [])]);
  }

  computer(name: string | undefined): OtherComputer | undefined {
    return computerCalled(name, HERE, this.#user.others());
  }

  #at(there: OtherComputer | undefined): User["own"] {
    return there?.commands.of(this.#user.sessionId) ?? this.#user.own;
  }

  /**
   * Asks the person to open that computer to this, also while they let the agent do all: it lasts, and is for all agents.
   * `wants`: what the agent is about to do there.
   */
  async opened(there: OtherComputer, began: number, signal: AbortSignal, wants = "run a command"): Promise<void> {
    const id = `open ${there.id}`;
    if (await there.commands.isOpen()) {
      // They did that in Settings meanwhile, or in another chat.
      this.#openings.close(id);
      if (this.#openings.hasDeclined(id)) throw new Error(DECLINED);
      return;
    }
    signal.throwIfAborted();
    const need = {
      id,
      title: `Let agents run commands on ${there.name}`,
      text:
        `The agent wants to ${wants} on ${there.name}, which no agent on another computer may now.\n\nOnce allowed, agents on all your ` +
        "computers can, with all that you may do there, until you switch it off in Settings, Computer use, under " +
        `${there.name}. ${this.#user.isBypassed() ? "This chat asks nothing, so its agent then runs them without a question." : "This chat still asks you before each command."}`,
      once: "always",
      yes: "Let agents run commands",
      does: async () => {
        // It may have gone since they were asked.
        const now = this.#user.others().find((one) => one.id === there.id);
        if (!now) throw new Error(`${there.name} is not in your account any more`);
        await now.commands.open();
      },
    } satisfies Need;
    try {
      await this.#openings.get(this.#user.ask, need, left(began), signal);
    } catch (error) {
      if (signal.aborted || this.#openings.hasDeclined(id)) throw error;
      // Maybe only its answer was lost.
      if (!(await there.commands.isOpen().catch(() => false))) throw error;
      this.#openings.close(id);
    }
  }
}

const on = (there: OtherComputer | undefined): string => (there ? ` on ${there.name}` : "");

/** As long a fence as it takes, so that nothing in the text ends it. */
function fenceFor(text: string, least: number): string {
  return "`".repeat(Math.max(least - 1, ...(text.match(/`+/g) ?? []).map(({ length }) => length)) + 1);
}

function fenced(text: string): string {
  const fence = fenceFor(text, 3);
  return `${fence}sh\n${text}\n${fence}`;
}

function inCode(text: string): string {
  const fence = fenceFor(text, 1);
  return text.includes("`") ? `${fence} ${text} ${fence}` : `${fence}${text}${fence}`;
}

/** What the agent hears, and beside it the same for the chat. */
function told(said: CommandSaid, there: OtherComputer | undefined) {
  const where = `\`terminal\` ${said.terminal}${on(there)}`;
  const how = {
    over: said.code === undefined ? "It has ended" : `It has ended with exit code ${said.code}`,
    runs: `It still runs in ${where}. ${USE_TERMINAL} waits for more`,
    asks: `It seems to wait for an answer in ${where}. Give it with ${USE_TERMINAL}, or ask the person when it is theirs to say`,
    secret: there
      ? `It asks for a secret in ${where}. Only the person can type it, in that terminal. Tell them so, and end your turn`
      : `It asks for a secret. Call ask_secret with \`tab\` ${said.terminal}`,
    gone: "Its terminal is gone, and the command with it",
  }[said.state];
  const lines = [
    `(${how}.)`,
    ...(said.isCut ? ["(Only the end of what it printed:)"] : []),
    ...(said.fullScreen ? ["(A full-screen program is running. What it shows cannot be read.)"] : []),
    said.output || "(It printed nothing.)",
  ];
  const command: CommandShown = { ...said, tab: tabOfCommand(said.terminal, there !== undefined) };
  return [{ type: "text" as const, text: lines.join("\n"), _meta: { [COMMAND_SAID]: command } }];
}
