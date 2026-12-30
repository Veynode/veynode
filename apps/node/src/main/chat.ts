import {
  type Computer,
  distinctNames,
  isFullChat,
  type Params,
  type Session,
  type SessionEvent,
} from "@veynode/protocol";
import { resolve } from "node:path";

import { parentOf } from "../acp/outline";
import { plainPath } from "../programs";
import { type Command, Failed, type Options, Usage } from "./arguments";
import { connectNode, type Far, type NodeLink } from "./ask-node";
import { find, type Here, notRunning } from "./background";

/** The chat waits for the person: a script tells by it. */
const WAITS = 4;

export async function chat(here: Here, { words, options }: Pick<Command, "words" | "options">): Promise<string> {
  if (!(await find(here))) throw new Failed(await notRunning(here), 3);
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

export async function run(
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
    for (const why of not) console.error(why);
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
  console.error(`In ${same} on ${name}`);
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
    if (reply) console.log(reply);
    throw new Error(why);
  }
  const more = end === "waits" ? `Waits for you: ${why}\nSee the choices: vn chat answer ${id}` : "";
  return { text: [reply, more].filter(Boolean).join("\n\n"), ...waits };
}

async function show(link: NodeLink, session: Session, { json }: Options): Promise<Said> {
  const { events, earlier } = await link.ask("session/open", { sessionId: session.id, after: 0 });
  if (json) return { text: JSON.stringify({ session, events, earlier }, null, 2) };
  const asked = session.asking?.text ?? session.takeover?.task;
  const lines = [
    ...(earlier ? ["(What was said before is left out)"] : []),
    transcript(events),
    ...(asked === undefined ? [] : [`Waits for you: ${asked}`]),
  ];
  return { text: lines.filter(Boolean).join("\n\n") };
}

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
  if (!choice) {
    const choices = asked.options.map(({ optionId, name }, i) => `  ${i + 1}  ${name}  (${optionId})`);
    return {
      text: [`Waits for you: ${session.asking!.text}`, ...choices, `vn chat answer ${sessionId} NUMBER`].join("\n"),
      waits: true,
    };
  }
  const option = asked.options.find(
    ({ optionId, name }, i) =>
      choice === String(i + 1) || choice === optionId || choice.toLowerCase() === name.toLowerCase(),
  );
  if (!option) throw new Usage(`There is no choice ${choice}. See them: vn chat answer ${sessionId}`);
  const turn = options.wait ? await follow(link, sessionId, { answered: requestId }) : undefined;
  await link.ask("session/answer", { sessionId, requestId, answer: { kind: "option", optionId: option.optionId } });
  if (!turn) return { text: `Answered: ${option.name}` };
  return tell(sessionId, await turn(), options.json);
}
