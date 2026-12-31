import {
  type Computer,
  distinctNames,
  isFullChat,
  leftOutOf,
  type Params,
  type Session,
  type SessionEvent,
  type ToolCallContent,
} from "@veynode/protocol";
import { resolve } from "node:path";

import { callIn, parentOf } from "../acp/outline";
import { plainPath } from "../programs";
import { type Command, Failed, type Options, Usage } from "./arguments";
import { connectNode, type Far, type NodeLink } from "./ask-node";
import { find, type Here, notRunning } from "./background";

/** The chat waits for the person: a script tells by it. */
const WAITS = 4;

/** Only probe before submitting. Retrying a send after losing its reply could run it twice. */
export async function waitForChatNode(
  ready: () => Promise<boolean>,
  pause: (ms: number) => Promise<unknown> = Bun.sleep,
): Promise<boolean> {
  const until = performance.now() + 3000;
  for (let attempt = 0; ; attempt++) {
    if (await ready()) return true;
    if (attempt >= 30 || performance.now() >= until) return false;
    await pause(100);
  }
}

export async function chat(here: Here, { words, options }: Pick<Command, "words" | "options">): Promise<string> {
  const sends = words[0] === "send" || words[0] === "new";
  const ready = async () => Boolean(await find(here));
  if (!(await (sends ? waitForChatNode(ready) : ready()))) throw new Failed(await notRunning(here), 3);
  const link = await connectNode(here);
  const opened = [link];
  const reach: Reach = async (computer) => {
    const far = await connectNode(here, false, computer);
    opened.push(far);
    return far;
  };
  try {
    const said = await run(link, words, options, { reach });
    if (said.waits) process.exitCode = WAITS;
    return said.text;
  } finally {
    for (const one of opened) one.close();
  }
}

type Prompt = Params<"session/prompt">["prompt"];
type Said = { text: string; waits?: true };

type Reach = (computer: Far) => Promise<NodeLink>;
type Given = {
  /** Connects to another computer. */
  reach: Reach;
  /** For words that are piped in instead of typed. */
  readInput?: () => Promise<string>;
  folder?: string;
};

/**
 * What an agent wrote, or another computer, as a terminal may get it: without escape sequences, without the control
 * characters but new line and tab, and without what turns the direction of a text around.
 */
const plain = (text: string) =>
  text
    // oxlint-disable-next-line no-control-regex
    .replace(/\x1b(?:\][^\x07\x1b\n]*(?:\x07|\x1b\\)|\[[0-?]*[ -/]*[@-~]|[ -/]*[0-Z\\^-~])/g, "")
    // oxlint-disable-next-line no-control-regex
    .replace(/[\x00-\x08\x0b-\x1f\x7f-\x9f\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, "");

/** All it gives to print is `plain`, but for JSON, which a program reads. */
export async function run(link: NodeLink, words: string[], options: Options, given: Given): Promise<Said> {
  try {
    const said = await act(link, words, options, given);
    const isJson = options.json && /^[[{]/.test(said.text);
    return isJson ? said : { ...said, text: plain(said.text) };
  } catch (error) {
    if (error instanceof Error) error.message = plain(error.message);
    throw error;
  }
}

async function act(
  link: NodeLink,
  [verb = "list", ...words]: string[],
  options: Options,
  { reach, readInput = piped, folder = process.cwd() }: Given,
): Promise<Said> {
  const computers = computersOf(link);
  const on = options.on === undefined ? undefined : named(computers, options.on);
  const wording = async (typed: string[]) => {
    const text = (typed.join(" ") || (await readInput())).trim();
    if (!text) throw new Usage(`Say what to write: vn chat ${verb} "…"`);
    return [{ type: "text", text }] satisfies Prompt;
  };
  const open = async ({ name, computer }: Named): Promise<Place> => {
    if (computer && !computer.online) throw new Error(`${name} is not connected now`);
    return { name, link: computer ? await reach({ id: computer.id, name }) : link, isHere: !computer };
  };
  /** The computer that was named, or else all that can be reached, this one first. */
  const places = async () => {
    if (on) return { there: [await open(on)], not: [] as string[] };
    const tried = await Promise.allSettled(computers.map(open));
    return {
      there: tried.flatMap((one) => (one.status === "fulfilled" ? [one.value] : [])),
      not: tried.flatMap((one) => (one.status === "rejected" ? [(one.reason as Error).message] : [])),
    };
  };

  if (verb === "list") {
    const { there, not } = await places();
    for (const why of not) console.error(plain(why));
    return { text: list(there, computers.length > 1, options) };
  }
  if (verb === "new") {
    const prompt = await wording(words);
    const place = await open(on ?? computers[0]!);
    return await begin(link, place, prompt, options, folder);
  }

  const [given, ...rest] = words;
  if (!["send", "show", "answer", "stop", "archive"].includes(verb)) throw new Usage(`There is no vn chat ${verb}`);
  if (!given) throw new Usage(`Say which chat: vn chat ${verb} ID`);
  // With its whole id one here is found without calling the others.
  const own = on ? undefined : link.hello.sessions.find(({ id }) => id === given);
  const { place, session } = own
    ? { place: { name: computers[0]!.name, link, isHere: true }, session: own }
    : found(await places(), given);
  const sessionId = session.id;
  if (verb === "show") return await show(place.link, session, options);
  if (verb === "answer") return await answer(place.link, session, rest.join(" "), options);
  if (verb === "stop") {
    await place.link.ask("session/cancel", { sessionId, stay: true });
    return { text: `Stopped ${sessionId}` };
  }
  if (verb === "archive") {
    await place.link.ask("session/archive", { sessionId, archived: true });
    return { text: `Archived ${sessionId}` };
  }
  return await send(place.link, sessionId, await wording(rest), options, { asking: session.asking });
}

const piped = async () => (process.stdin.isTTY ? "" : await Bun.stdin.text());

/** Without `computer` it is this one. */
type Named = { name: string; computer?: Computer };
type Place = { name: string; link: NodeLink; isHere: boolean };

/** This one first. */
function computersOf({ hello }: NodeLink): Named[] {
  const others = hello.computers ?? [];
  const [own, ...names] = distinctNames([{ id: undefined, name: hello.config?.name ?? hello.name }, ...others]);
  return [{ name: own! }, ...others.map((computer, i) => ({ name: names[i]!, computer }))];
}

/** By its name, or the beginning of it, in any case of the letters. */
function named(computers: Named[], given: string): Named {
  const said = given.toLowerCase();
  const exact = computers.filter(({ name }) => name.toLowerCase() === said);
  const fit = exact.length ? exact : computers.filter(({ name }) => name.toLowerCase().startsWith(said));
  if (fit.length === 1) return fit[0]!;
  const all = computers.map(({ name }) => name).join(", ");
  throw new Error(`${fit.length ? "More than one computer" : "No computer"} is called ${given}. There are: ${all}`);
}

const chatsOf = (sessions: Session[]) =>
  sessions
    .filter((one) => one.agent !== undefined && isFullChat(one) && !one.run)
    .sort((a, b) => b.updatedAt - a.updatedAt);

/** By its id or the beginning of it. A side chat too, for who has its whole id. */
function found({ there, not }: { there: Place[]; not: string[] }, given: string) {
  const all = there.flatMap((place) => place.link.hello.sessions.map((session) => ({ place, session })));
  const exact = all.filter(({ session }) => session.id === given);
  const fit = exact.length
    ? exact
    : there.flatMap((place) =>
        chatsOf(place.link.hello.sessions)
          .filter(({ id }) => id.startsWith(given))
          .map((session) => ({ place, session })),
      );
  if (fit.length === 1) return fit[0]!;
  if (fit.length) throw new Error(`${fit.length} chats begin with ${given}`);
  throw new Error([`There is no chat ${given}`, ...not].join(". "));
}

/** `isAmong`: there is more than one computer, so each line says which. */
function list(there: Place[], isAmong: boolean, { all, json }: Options): string {
  const chats = there
    .flatMap(({ name, link }) => chatsOf(link.hello.sessions).map((one) => ({ ...one, computer: name })))
    .filter((one) => all || one.archivedAt === undefined)
    .sort((a, b) => b.updatedAt - a.updatedAt);
  if (json) return JSON.stringify(chats, null, 2);
  if (chats.length === 0) return 'There are no chats. Begin one: vn chat new "…"';
  return chats
    .map(({ id, status, agent, title, cwd, computer }) =>
      [
        id.slice(0, 8),
        status.padEnd(7),
        ...(isAmong ? [computer] : []),
        agent!.padEnd(8),
        title || "New chat",
        `(${cwd})`,
      ].join("  "),
    )
    .join("\n");
}

/** `home`: the node here, which knows what project `folder` is in. */
async function begin(home: NodeLink, place: Place, prompt: Prompt, options: Options, folder: string): Promise<Said> {
  const { agents, sessions } = place.link.hello;
  const agent = options.agent ?? chatsOf(sessions)[0]?.agent ?? agents[0]?.id;
  if (!agents.some(({ id }) => id === agent))
    throw new Error(
      `There is no agent ${agent ?? ""} on ${place.name}. Those there are: ${agents.map(({ id }) => id).join(", ")}`,
    );
  const config = Object.fromEntries(
    (["model", "mode"] as const).flatMap((id) => (options[id] ? [[id, options[id]]] : [])),
  );
  const cwd = place.isHere
    ? plainPath(resolve(folder, options.cwd ?? "."))
    : (options.cwd ?? (await sameProject(home, place, folder)));
  const { id } = await place.link.ask("session/create", { agent: agent!, cwd, config });
  return await send(place.link, id, prompt, options, { first: true });
}

/** Where the project of `folder` is on that computer. */
async function sameProject(home: NodeLink, { name, link }: Place, folder: string): Promise<string> {
  const project = await home.ask("folder/project", { path: folder });
  const say = "Say which folder there: --cwd FOLDER";
  if (!project) throw new Error(`This folder is in no Git repository. ${say}`);
  const same = await link.ask("folder/same", project);
  if (same === null) throw new Error(`${name} does not have this project. ${say}`);
  // Before the message goes: it is not where they stand.
  console.error(plain(`In ${same} on ${name}`));
  return same;
}

async function send(
  link: NodeLink,
  sessionId: string,
  prompt: Prompt,
  { wait, json }: Options,
  { first, asking }: { first?: true; asking?: Session["asking"] },
): Promise<Said> {
  const id = crypto.randomUUID();
  const turn = wait ? await follow(link, sessionId, { promptId: id }) : undefined;
  await link.ask("session/prompt", { sessionId, prompt, id, ...(first && { first }) });
  if (!turn) return { text: json ? JSON.stringify({ id: sessionId }) : sessionId };
  // Before the wait, which may be long: with this they can look, or stop it.
  if (!json) console.error(`Chat ${sessionId}`);
  // Behind a question the message only waits, and nothing new is said of that.
  const outcome: Outcome = asking ? { reply: "", end: "waits", why: asking.text } : await turn();
  return tell(sessionId, outcome, json);
}

type Outcome = { reply: string; end: "done" | "waits" | "failed"; why?: string | undefined };

/**
 * Listens from now on for what comes of a turn. `promptId`: the turn that answers that message; without one, what comes
 * next. `answered`: the question that is just being answered. Answers with what to wait for.
 */
async function follow(
  link: NodeLink,
  sessionId: string,
  { promptId, answered }: { promptId?: string; answered?: string },
): Promise<() => Promise<Outcome>> {
  let isMine = promptId === undefined;
  /** What it says, a new part after each step. */
  const parts: string[] = [""];
  let over: (outcome: Omit<Outcome, "reply">) => void;
  const ended = new Promise<Omit<Outcome, "reply">>((done) => (over = done));

  const entry = (event: SessionEvent) => {
    if (event.type === "prompt" && event.id === promptId) isMine = true;
    if (!isMine) return;
    if (event.type === "turn_end")
      over(event.stopReason === "cancelled" ? { end: "failed", why: "It was stopped" } : { end: "done" });
    else if (event.type === "error") over({ end: "failed", why: event.message });
    else if (event.type === "update") {
      const { update } = event;
      if (update.sessionUpdate === "tool_call") parts.push("");
      else if (update.sessionUpdate === "agent_message_chunk" && update.content.type === "text" && !parentOf(update))
        parts[parts.length - 1] += update.content.text;
    }
  };

  link.hear((news) => {
    if (news.event === "log" && news.sessionId === sessionId) news.entries.forEach(entry);
    else if (news.event === "session" && news.session.id === sessionId) {
      // What it wants done by hand is not waited for: its turn goes on or ends by itself.
      const { asking } = news.session;
      if (asking && asking.requestId !== answered) over({ end: "waits", why: asking.text });
    } else if (news.event === "state" && news.sessionId === sessionId) {
      // Somebody stopped the turn that it waited for.
      if (news.state.queue?.some((one) => one.id === promptId && one.stays))
        over({ end: "failed", why: "It was stopped. Your message waits in the chat" });
    } else if (news.event === "session_removed" && news.sessionId === sessionId)
      over({ end: "failed", why: "The chat was deleted" });
  });
  // Only who shows a chat is told its log.
  await link.ask("session/open", { sessionId, after: 0 });

  return async () => {
    const outcome = await Promise.race([ended, link.lost]);
    const reply = parts.map((part) => part.trim()).filter(Boolean);
    return { ...outcome, reply: reply.join("\n\n") };
  };
}

function tell(id: string, { reply, end, why }: Outcome, json: boolean | undefined): Said {
  const waits = end === "waits" ? ({ waits: true } as const) : {};
  if (json) {
    if (end === "failed") process.exitCode = 1;
    return { text: JSON.stringify({ id, status: end, reply, ...(why && { why }) }), ...waits };
  }
  if (end === "failed") {
    if (reply) console.log(plain(reply));
    throw new Error(why);
  }
  const more = end === "waits" ? `${waitsFor(why!)}\nAll of it and the choices: vn chat answer ${id}` : "";
  return { text: [reply, more].filter(Boolean).join("\n\n"), ...waits };
}

async function show(link: NodeLink, session: Session, { json }: Options): Promise<Said> {
  const { events, earlier } = await link.ask("session/open", { sessionId: session.id, after: 0 });
  if (json) return { text: JSON.stringify({ session, events, earlier }, null, 2) };
  const { asking, takeover } = session;
  const asked = asking
    ? `${waitsFor(asking.text)}\nAll of it and the choices: vn chat answer ${session.id}`
    : takeover && `Waits for you: ${takeover.task}`;
  const lines = [
    ...(earlier ? ["(What was said before is left out)"] : []),
    transcript(events),
    ...(asked === undefined ? [] : [asked]),
  ];
  return { text: lines.filter(Boolean).join("\n\n") };
}

/** What a list has of a question, which ends in "…" where it was cut. */
const waitsFor = (text: string) => `Waits for you: ${text}${text.endsWith("…") ? "\n(This is cut.)" : ""}`;

/** What was said, with a line for each step. */
function transcript(events: SessionEvent[]): string {
  const parts: { is: "said" | "step" | "other"; text: string; call?: string }[] = [];
  const add = (is: "said" | "step" | "other", text: string, call?: string) =>
    parts.push({ is, text, ...(call && { call }) });
  for (const event of events) {
    if (event.type === "prompt") {
      const text = event.content.map((block) => (block.type === "text" ? block.text : `[${block.type}]`)).join(" ");
      add("other", text.replace(/^/gm, "> "));
    } else if (event.type === "error") add("other", `Failed: ${event.message}`);
    else if (event.type === "update") {
      const { update } = event;
      if (update.sessionUpdate === "agent_message_chunk" && update.content.type === "text" && !parentOf(update)) {
        const last = parts.at(-1);
        if (last?.is === "said") last.text += update.content.text;
        else add("said", update.content.text);
      } else if (update.sessionUpdate === "tool_call" && !parentOf(update))
        add("step", `  · ${update.title}`, update.toolCallId);
      else if (update.sessionUpdate === "tool_call_update" && update.title) {
        const step = parts.find((part) => part.call === update.toolCallId);
        if (step) step.text = `  · ${update.title}`;
      }
    }
  }
  // Steps stand close together.
  return parts
    .filter(({ text }) => text.trim())
    .map(({ is, text }, i, all) => {
      const gap = i === 0 ? "" : is === "step" && all[i - 1]!.is === "step" ? "\n" : "\n\n";
      return gap + (is === "step" ? text : text.trim());
    })
    .join("");
}

async function answer(link: NodeLink, session: Session, choice: string, options: Options): Promise<Said> {
  const sessionId = session.id;
  const requestId = session.asking?.requestId ?? session.takeover?.requestId;
  if (requestId === undefined) throw new Error("This chat asks nothing");
  const { events } = await link.ask("session/open", { sessionId, after: 0 });
  const asked = events.find((event) => event.type === "permission" && event.requestId === requestId);
  if (asked?.type !== "permission") throw new Error("This one can only be answered in Veynode: vn open");
  const { toolCallId } = asked.toolCall;
  // The log as a page gets it has not all that the call was given, nor all of the question itself: this has.
  const about = await link.ask("session/call", { sessionId, toolCallId });
  const { text, hidden } = requestOf(about, requestId, session.asking!.text);
  // What allows names what was shown: by the time a number is typed, it may ask something else.
  const code = Bun.hash(`${requestId}\n${text}`).toString(36).slice(-4);
  const isAllow = ({ kind }: { kind: string }) => kind.startsWith("allow");
  if (!choice) {
    const choices = asked.options.flatMap((option, i) =>
      hidden && isAllow(option) ? [] : [`  ${i + 1}  ${option.name}  (${option.optionId})`],
    );
    const note = hidden ? [`${hidden}, so it cannot be allowed from here. Look at it in Veynode: vn open`] : [];
    const how = !hidden && asked.options.some(isAllow) ? `NUMBER ${code}` : "NUMBER";
    return {
      text: [`Waits for you: ${text}`, ...note, ...choices, `vn chat answer ${sessionId} ${how}`].join("\n"),
      waits: true,
    };
  }
  // The code is the last word, as a name of a choice may be several.
  const words = choice.split(" ");
  const isSeen = words.length > 1 && words.at(-1) === code;
  const chosen = isSeen ? words.slice(0, -1).join(" ") : choice;
  const option = asked.options.find(
    ({ optionId, name }, i) =>
      chosen === String(i + 1) || chosen === optionId || chosen.toLowerCase() === name.toLowerCase(),
  );
  if (!option) throw new Usage(`There is no choice ${choice}. See them: vn chat answer ${sessionId}`);
  if (hidden && isAllow(option)) throw new Error(`${hidden}, so it can only be allowed in Veynode: vn open`);
  if (isAllow(option) && !isSeen)
    throw new Error(`To allow it, read what it asks now and type the code shown there: vn chat answer ${sessionId}`);
  const turn = options.wait ? await follow(link, sessionId, { answered: requestId }) : undefined;
  await link.ask("session/answer", { sessionId, requestId, answer: { kind: "option", optionId: option.optionId } });
  if (!turn) return { text: plain(`Answered: ${option.name}`) };
  return tell(sessionId, await turn(), options.json);
}

/**
 * All of what an agent asks to be allowed. `about`: what the log has of the call, as much of which may only be said before
 * the question, and the question itself. `hidden`: why the person does not see all of it here.
 */
function requestOf(about: SessionEvent[], requestId: string, short: string): { text: string; hidden?: string } {
  const isAsked = (event: SessionEvent) => event.type === "permission" && event.requestId === requestId;
  const asked = about.find(isAsked);
  // What was asked before of the same call is not asked now. The question comes last: its words count.
  const calls = [...about.filter((event) => event.type !== "permission"), ...(asked ? [asked] : [])].flatMap(
    (event) => callIn(event) ?? [],
  );
  let title: string | undefined;
  let kind: string | undefined;
  let input: unknown;
  const places = new Set<string>();
  const paths = new Set<string>();
  // By what they are, as a later update may say the same again, or only a part.
  const content = new Map<string, ToolCallContent>();
  for (const call of calls) {
    title = call.title ?? title;
    kind = call.kind ?? kind;
    const now = call.rawInput;
    if (now !== undefined) input = isRecord(now) && isRecord(input) ? { ...input, ...now } : now;
    for (const { path, line } of call.locations ?? []) {
      paths.add(path);
      places.add(line == null ? path : `${path}:${line}`);
    }
    // One call may hold the same change twice, in two places of a file: both are shown.
    const times = new Map<string, number>();
    for (const part of call.content ?? []) {
      const key = JSON.stringify(part);
      times.set(key, (times.get(key) ?? 0) + 1);
      content.set(`${times.get(key)} ${key}`, part);
    }
  }

  let isLeftOut = false;
  const block = (name: string, text: string) => `  ${name}:\n${text.replace(/^/gm, "    ")}`;
  const { command, ...others } = isRecord(input) ? input : {};
  const parts: string[] = [];
  if (typeof command === "string") {
    parts.push(block("Command", command));
    if (Object.keys(others).length > 0) parts.push(block("Also", JSON.stringify(others, null, 2)));
  } else if (input !== undefined) parts.push(block("Input", JSON.stringify(input, null, 2)));
  if (places.size > 0) parts.push(block("Where", [...places].join("\n")));
  const changed = new Set<string>();
  let hasWords = false;
  for (const part of content.values()) {
    // What a command prints, which is no part of what is asked.
    if (part.type === "terminal") continue;
    if (part.type === "diff") {
      changed.add(part.path);
      if (leftOutOf(part)) isLeftOut = true;
      else parts.push(block(`Change to ${part.path}`, unix(diffOf(part.oldText, part.newText))));
      continue;
    }
    if (part.type !== "content") {
      isLeftOut = true;
      continue;
    }
    const { content: said } = part;
    const words =
      said.type === "text"
        ? said.text
        : said.type === "resource_link"
          ? said.uri
          : said.type === "resource" && "text" in said.resource
            ? said.resource.text
            : undefined;
    if (words === undefined) isLeftOut = true;
    else {
      hasWords = true;
      parts.push(block("Says", unix(words)));
    }
  }

  const hasDiff = changed.size > 0;
  // An agent leaves out a change that is too large: its file is named, and nothing says what becomes of it.
  if (kind === "edit" && hasDiff && [...paths].some((path) => !changed.has(path))) isLeftOut = true;
  const hasInput = isRecord(input) ? Object.keys(input).length > 0 : input !== undefined;
  // A title alone is not what would be run or changed.
  const isTold =
    kind === "execute"
      ? command !== undefined
      : kind === "edit"
        ? hasDiff || hasInput
        : hasInput || hasDiff || hasWords || places.size > 0;
  const text = [(title ?? short).replace(/\n/g, "\n    "), ...parts].join("\n");
  const hidden =
    !asked || isLeftOut || !isTold
      ? "Not all of it can be shown here"
      : plain(text) !== text.replaceAll("\r\n", "\n")
        ? "It has hidden characters, which are not shown here"
        : undefined;
  return { text, ...(hidden && { hidden }) };
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

/** With the line ends of Unix: a file with those of Windows has no hidden characters for it. A command keeps its own. */
const unix = (text: string) => text.replace(/\r(?=\n|$)/g, "");

/** Every line of both: those that stay, at the start and the end, then what goes and what comes. */
function diffOf(oldText: string | null | undefined, newText: string): string {
  const after = newText.split("\n");
  if (oldText == null) return after.map((line) => `+ ${line}`).join("\n");
  const before = oldText.split("\n");
  let start = 0;
  while (start < before.length && start < after.length && before[start] === after[start]) start++;
  let end = 0;
  while (
    end < before.length - start &&
    end < after.length - start &&
    before[before.length - 1 - end] === after[after.length - 1 - end]
  )
    end++;
  const marked = (mark: string, lines: string[]) => lines.map((line) => `${mark} ${line}`);
  return [
    ...marked(" ", before.slice(0, start)),
    ...marked("-", before.slice(start, before.length - end)),
    ...marked("+", after.slice(start, after.length - end)),
    ...marked(" ", before.slice(before.length - end)),
  ].join("\n");
}
