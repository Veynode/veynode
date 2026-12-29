import {
  type ClientContext,
  methods,
  type SessionConfigSelectOption,
  type SessionModeState,
  type SessionUpdate,
  type ToolCallUpdate,
} from "@agentclientprotocol/sdk";
import {
  type AvailableCommand,
  type Command,
  type ContentBlock,
  type SessionConfigOption,
  type SessionState,
  withoutPicture,
} from "@veynode/protocol";

import type { LastChosen } from "../store/last-chosen";

/** How a session is, with the commands as its agent says them. A page gets it as `toldState` has it. */
export type State = Omit<SessionState, "commands"> & { commands: AvailableCommand[] };

/** One setting of an agent, and what it is set to. */
export type Setting = readonly [id: string, value: string | boolean];

/** The model it is set to: how much context there is depends on it. */
export const modelOf = ({ config }: Pick<SessionState, "config">) =>
  config.find(({ category }) => category === "model")?.currentValue;

/** What another chat was set to, as a setting of this one. Undefined when it is not offered here, or not any more. */
export function sameAs(
  config: SessionConfigOption[],
  of: keyof LastChosen,
  last: string | undefined,
): Setting | undefined {
  const option = config.find(({ category }) => category === of);
  if (option?.type !== "select" || last === undefined) return undefined;
  const values = option.options.flatMap((one) => ("options" in one ? one.options : [one]));
  return values.some(({ value }) => value === last) ? [option.id, last] : undefined;
}

/** What the next chat is to begin with after this one. */
export function chosenIn(config: SessionConfigOption[]): LastChosen {
  const valueOf = (of: keyof LastChosen) => {
    const option = config.find(({ category }) => category === of);
    return option?.type === "select" ? { [of]: option.currentValue } : {};
  };
  return { ...valueOf("model"), ...valueOf("thought_level") };
}

/** The models an agent offers in its settings. */
export function modelsIn(config: SessionConfigOption[]): { id: string; name: string }[] {
  const model = config.find(({ category }) => category === "model");
  if (model?.type !== "select") return [];
  const all = model.options.flatMap((option) => ("options" in option ? option.options : [option]));
  return all.map(({ value, name }) => ({ id: value, name }));
}

/** The settings with the models of `offered`, unless the one that is chosen is not among them. */
export function withModels(config: SessionConfigOption[], offered: SessionConfigOption | undefined) {
  if (offered?.type !== "select") return config;
  const values = offered.options.flatMap((option) => ("options" in option ? option.options : [option]));
  return config.map((option) =>
    option.type === "select" && option.id === offered.id && values.some(({ value }) => value === option.currentValue)
      ? { ...option, options: offered.options }
      : option,
  );
}

type Offer = { id: string; name: string; description?: string | null | undefined };

/** Not in ACP any more, and so not in its library. */
type Models = {
  currentModelId: string;
  availableModels: { modelId: string; name: string; description?: string | null }[];
};

const OLDER = { veynode: { isOlder: true } };

const olderOption = (
  id: "mode" | "model",
  name: string,
  currentValue: string,
  offers: Offer[],
): SessionConfigOption => ({
  ...{ id, name, category: id, type: "select", currentValue, _meta: OLDER },
  options: offers.map((offer) => ({ value: offer.id, name: offer.name, description: offer.description ?? null })),
});

/** Older agents have modes and models instead of settings. They are shown as the settings they are. */
export function configOf(answer: {
  configOptions?: SessionConfigOption[] | null;
  modes?: SessionModeState | null;
}): SessionConfigOption[] {
  if (answer.configOptions?.length) return answer.configOptions;
  const { modes, models } = answer as typeof answer & { models?: Models | null };
  return [
    ...(modes ? [olderOption("mode", "Mode", modes.currentModeId, modes.availableModes)] : []),
    ...(models?.availableModels.length
      ? [
          olderOption(
            ...(["model", "Model", models.currentModelId] as const),
            models.availableModels.map(({ modelId: id, name, description }) => ({ id, name, description })),
          ),
        ]
      : []),
  ];
}

/** The same for a new session: an agent that tells none then has none, and gets ours. */
export function configOfNew(answer: Parameters<typeof configOf>[0]): SessionConfigOption[] {
  const config = configOf(answer);
  return config.length > 0 ? config : [OUR_MODE];
}

/** The same for one that is opened again. Some agents tell none then, though they have some. */
export function configOfOpened(answer: Parameters<typeof configOf>[0], before: SessionConfigOption[]) {
  const config = configOf(answer);
  return config.length > 0 ? config : before.filter((option) => isOurs(option));
}

/** Sets one setting of a session, in the way its agent knows, and says how all of them are then. */
export async function choose(
  agent: Pick<ClientContext, "request">,
  sessionId: string,
  config: () => SessionConfigOption[],
  [configId, value]: Setting,
): Promise<SessionConfigOption[]> {
  const option = config().find(({ id }) => id === configId);
  const chosen = () =>
    // The agent may have said something of the others meanwhile.
    config().map((one) =>
      one.id === configId && one.type === "select" ? { ...one, currentValue: String(value) } : one,
    );
  if (option && isOurs(option)) return chosen();
  if (!(option?._meta?.veynode as { isOlder?: true } | undefined)?.isOlder) {
    const { configOptions } = await agent.request(
      methods.agent.session.setConfigOption,
      typeof value === "boolean" ? { sessionId, configId, type: "boolean", value } : { sessionId, configId, value },
    );
    return configOptions;
  }
  if (option?.category === "mode")
    await agent.request(methods.agent.session.setMode, { sessionId, modeId: String(value) });
  else await agent.request("session/set_model", { sessionId, modelId: String(value) });
  return chosen();
}

/** The mode in which Veynode says yes for the person. Claude Code calls its own the same. */
export const BYPASS = "bypassPermissions";

const OURS = { veynode: { isOurs: true } };
/** Whether it is a setting, or a choice in one, that Veynode has made and the agent knows nothing of. */
export const isOurs = ({ _meta }: { _meta?: { [key: string]: unknown } | null }): boolean =>
  (_meta?.veynode as { isOurs?: true } | undefined)?.isOurs === true;

const BYPASS_OPTION: SessionConfigSelectOption = {
  value: BYPASS,
  name: "Bypass permissions",
  description: "Approve everything without asking, also what cannot be undone.",
  _meta: OURS,
};

/** For an agent that has no modes: it hears nothing of this one. */
const OUR_MODE: Extract<SessionConfigOption, { type: "select" }> = {
  ...{ id: "veynode.mode", name: "Mode", category: "mode", type: "select", currentValue: "default", _meta: OURS },
  options: [
    { value: "default", name: "Default", description: "The agent asks when it wants to.", _meta: OURS },
    BYPASS_OPTION,
  ],
};

/** What agents call their own mode in which they ask for nothing: `bypass_permissions` is one too. */
const plainName = (mode: unknown) =>
  String(mode)
    .toLowerCase()
    .replace(/[^a-z]/g, "");
const NAMED_AS_OURS = ["bypasspermissions", "agentfullaccess"];
const ASKING_NOTHING = [...NAMED_AS_OURS, "yolo"];

export const isBypassed = (config: SessionConfigOption[]): boolean =>
  config.some(({ category, currentValue }) => category === "mode" && ASKING_NOTHING.includes(plainName(currentValue)));

/** Whether the agent decides by itself what it asks about, as Claude Code does in the mode of that name. */
export const isAuto = (config: SessionConfigOption[]): boolean =>
  config.some(({ category, currentValue }) => category === "mode" && plainName(currentValue) === "auto");

/** Whether that is a mode of Veynode's, of which the agent knows nothing. */
export const isBypassedByUs = (config: SessionConfigOption[]): boolean =>
  config.some(
    (option) =>
      option.category === "mode" && option.currentValue === BYPASS && choicesOf(option).some((one) => isOurs(one)),
  );

const choicesOf = (option: SessionConfigOption): SessionConfigSelectOption[] =>
  option.type === "select" ? option.options.flatMap((one) => ("options" in one ? one.options : [one])) : [];

/**
 * The mode of its own that an agent is in while Veynode says yes: `wanted`, or else one in which it works and may ask.
 * Undefined for one that needs none of ours, or has only modes that change nothing.
 */
export function modeBehind(option: SessionConfigOption | undefined, wanted?: string): string | undefined {
  if (!option) return undefined;
  const all = choicesOf(option);
  const own = all.filter((one) => !isOurs(one)).map(({ value }) => value);
  // Some are in a mode that they do not offer.
  const known = own.length < all.length ? own : [...own, String(option.currentValue)];
  if (known.some((value) => NAMED_AS_OURS.includes(plainName(value)))) return undefined;
  const working = own.filter((value) => !ONLY_READING.includes(value) && !ASKING_NOTHING.includes(plainName(value)));
  // For some it is a mode for questions about the code, for others the one in which they ask first.
  return (
    [wanted, "default", working.find((value) => value !== "ask")].find(
      (value) => value !== undefined && working.includes(value),
    ) ?? working[0]
  );
}

/**
 * The settings with that mode after the agent's own, which knows nothing of it and is in its mode `behind` meanwhile.
 * One with such a mode under that name keeps its own. `isOn`: the person has chosen ours. An agent that goes to another
 * mode by itself ends it.
 */
export function withBypass(config: SessionConfigOption[], isOn: boolean, wanted?: string): SessionConfigOption[] {
  // It has not told them: that says nothing of its modes.
  if (config.length === 0) return config;
  const mode = config.find(({ category }) => category === "mode");
  if (!mode || isOurs(mode))
    return [...config.filter((one) => one !== mode), { ...OUR_MODE, currentValue: isOn ? BYPASS : "default" }];
  const behind = modeBehind(mode, wanted);
  if (behind === undefined) return config;
  const now = mode.currentValue === BYPASS ? behind : String(mode.currentValue);
  return config.map((one) =>
    one !== mode || one.type !== "select"
      ? one
      : {
          ...one,
          currentValue: isOn && now === behind ? BYPASS : now,
          options: [...choicesOf(one).filter(({ value }) => value !== BYPASS), BYPASS_OPTION],
        },
  );
}

/** What the agents call the mode in which they change nothing by themselves. */
const ONLY_READING = ["read-only", "plan"];

/**
 * For Claude Code in a side chat, in place of what its plan mode says to do. Else it writes a plan about any question and
 * asks for a yes to it, which nobody can give there. The tool for that stays: without it the agent would have others than
 * its parent, and might read all that was said before anew.
 */
export const ONLY_ANSWERS = {
  options: {
    planModeInstructions:
      "This is a side chat beside the work, for a question of the person's. Answer it in the conversation, after reading " +
      "what you need. Make no plan: write no plan file, do not call ExitPlanMode, and do not offer to begin the work. " +
      "When the question is answered, end your turn.",
  },
};

/** The same for a run of a scheduled task that is not to change anything. */
export const ONLY_TELLS = {
  options: {
    planModeInstructions:
      "This is a task that only reads. Do it, and say what came of it in the conversation. Make no plan: write no plan " +
      "file, do not call ExitPlanMode, and do not offer to begin any work. When it is done, end your turn.",
  },
};

/** What the agents call the mode in which they ask before they change something. */
const ASKING_FIRST = ["default", "read-only"];

const modesOf = (config: SessionConfigOption[]) => {
  const mode = config.find(({ category }) => category === "mode");
  if (mode?.type !== "select") return undefined;
  const values = mode.options.flatMap((option) => ("options" in option ? option.options : [option]));
  return { mode, values: values.map(({ value }) => value) };
};

/** The setting in which it asks first. Null: it has modes, but none of them is that. Undefined: it has none at all. */
export function askingFirst(config: SessionConfigOption[]): Setting | null | undefined {
  const { mode, values = [] } = modesOf(config) ?? {};
  const value = ASKING_FIRST.find((name) => values.includes(name));
  return mode && (value === undefined ? null : [mode.id, value]);
}

/** The setting in which it asks for nothing, where it has one. */
export function askingNothing(config: SessionConfigOption[]): Setting | undefined {
  const { mode, values = [] } = modesOf(config) ?? {};
  return mode && values.includes(BYPASS) ? [mode.id, BYPASS] : undefined;
}

/** Why an agent has no side chats. */
export const readsNever = (agent: string) => new Error(`${agent} has no mode that only reads, which a side chat needs`);

/** The setting that keeps it to reading. Undefined for an agent that has none. */
export function onlyReading(config: SessionConfigOption[]): { id: string; value: string; isSet: boolean } | undefined {
  const { mode, values = [] } = modesOf(config) ?? {};
  const value = ONLY_READING.find((name) => values.includes(name));
  return !mode || value === undefined ? undefined : { id: mode.id, value, isSet: mode.currentValue === value };
}

/**
 * The updates that say how the session is now, as a change to its state. The others are its history:
 * for them this is undefined.
 */
export function stateChange(update: SessionUpdate, now: State): Partial<State> | undefined {
  switch (update.sessionUpdate) {
    case "available_commands_update":
      return { commands: update.availableCommands };
    case "config_option_update":
      return { config: update.configOptions };
    case "current_mode_update":
      return {
        config: now.config.map((option) =>
          option.category === "mode" && option.type === "select"
            ? { ...option, currentValue: update.currentModeId }
            : option,
        ),
      };
    case "usage_update":
      return { usage: { used: update.used, size: update.size } };
    default:
      return undefined;
  }
}

/** An App in the conversation does it, and not the agent. */
export const isOfApp = ({ _meta }: ToolCallUpdate): boolean =>
  (_meta?.veynode as { app?: unknown } | undefined)?.app !== undefined;

/** Claude's adapter says of what a subagent does to which call it belongs. */
export const isOfSubagent = ({ _meta }: SessionUpdate): boolean =>
  typeof (_meta?.claudeCode as { parentToolUseId?: unknown } | undefined)?.parentToolUseId === "string";

/**
 * Claude's adapter repeats every tool's result under `_meta`, an edited file with all its text. What it
 * says besides stays; an update that said nothing else is undefined.
 */
export function withoutRepeats(update: SessionUpdate): SessionUpdate | undefined {
  const claude = update._meta?.claudeCode;
  if (!claude || typeof claude !== "object" || !("toolResponse" in claude)) return update;
  const { toolResponse: _, ...rest } = claude;
  const trimmed = { ...update, _meta: { ...update._meta, claudeCode: rest } };
  const said = Object.keys(trimmed).filter((key) => !["sessionUpdate", "toolCallId", "_meta"].includes(key));
  return said.length > 0 || Object.keys(trimmed._meta).length > 1 ? trimmed : undefined;
}

/** A page shows one line of it, and looks for words in all of it. */
const MOST_DESCRIPTION = 400;

/** What a page gets of it: the larger pictures of the prompts that wait by their names, and of a command what it shows. */
export function toldState(state: State): SessionState;
export function toldState(state: Partial<State>): Partial<SessionState>;
export function toldState({ commands, queue, later, ...state }: Partial<State>): Partial<SessionState> {
  return {
    ...state,
    ...(commands && { commands: commands.map(toldCommand) }),
    ...(queue && { queue: queue.map(withoutItsPictures) }),
    ...(later && { later: later.map(withoutItsPictures) }),
  };
}

const withoutItsPictures = <T extends { content: ContentBlock[] }>(prompt: T): T => ({
  ...prompt,
  content: prompt.content.map(withoutPicture),
});

/**
 * An agent has its skills among its commands. Claude Code and Codex mark them, each in its way, for whoever knows the
 * extension of ACP that the node asks for. The others do not say.
 */
function toldCommand({ name, description, _meta }: AvailableCommand): Command {
  const { air } = (_meta?.jetbrains ?? {}) as { air?: { kind?: unknown; skillPath?: unknown } };
  const isSkill = air?.kind === "skill" || air?.skillPath !== undefined;
  return { name, description: description.slice(0, MOST_DESCRIPTION), ...(isSkill && { isSkill }) };
}
