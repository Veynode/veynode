import { isFullChat } from "@veynode/protocol";
import { existsSync, realpathSync, statSync } from "node:fs";
import { isAbsolute } from "node:path";
import { z } from "zod";

import { sendThere, startThere, waitThere } from "./far-chat-tools";
import { ANSWER_MS } from "./consent";
import { agentNamed, CHANGES, COMES_BY_ITSELF, goesOn, inWords, modelNamed, type Office, sentTo } from "./office";
import { define, type OwnTool, words } from "./tool";

/** Both are a question to the person itself, where one is needed. */
export const START_CHAT = "start_chat";
export const SEND_TO_CHAT = "send_to_chat";
export const WAIT_FOR_CHAT = "wait_for_chat";
const LOOK_MS = 250;

/** Each is a process with a model behind it. */
const MOST_AT_WORK = 8;
/** What the person allows with "always" for all chats that this one starts. */
const ALL = { id: "start chats", title: "Start other chats" };

export const OFFICE_INSTRUCTIONS = `Work for a model of your own maker goes to a subagent of your own. For another \
maker's, such as Codex, or on another computer, start_chat begins a chat, and send_to_chat writes to one. What it said \
last comes to you by itself as a message: go on or end your turn. Two that change the same files \
get in each other's way.`;

/** Agents call a folder by its real path too, where the chat has it by a link. That of the chat may be gone. */
const isSame = (folder: string, other: string | undefined) =>
  other !== undefined && existsSync(other) && realpathSync(folder) === realpathSync(other);

const REPORTS = z
  .boolean()
  .default(true)
  .describe("Whether you hear by yourself when it is done. Not for an agent in a workflow script");

export function officeTools(office: Office): OwnTool[] {
  return [startChat(office), sendToChat(office), waitForChat(office)];
}

function startChat(office: Office): OwnTool {
  const { own, consent, ask } = office;
  return define({
    name: START_CHAT,
    title: "Start a chat",
    description:
      "Begins a new chat in the person's list, with any agent there is. That one starts to work on `message` at once, " +
      "and knows nothing of this conversation. The person is asked before.",
    reads: false,
    input: z.object({
      message: words(20_000).describe(
        "All that its agent has to know: what the person asked for in their words, where to look, what was found before if it looks again, and what it is to tell you in the end",
      ),
      title: words(80).describe(
        "What it is called in the person's list, in a few words of their language, without the agent's name",
      ),
      folder: z
        .string()
        .optional()
        .describe(
          "Where it works, an absolute path. Without it, where you do. With `computer`: from the home folder there, and without it in none",
        ),
      computer: z.string().optional().describe("Another computer of the person's, by its name. Without it, this one"),
      agent: words(100).optional().describe("Its name or id: codex. Without it, one like you"),
      model: words(100)
        .optional()
        .describe("As its agent calls it, or a part of that: haiku. Without it the one the person used last"),
      changes: z
        .enum(["never", "ask", "allowed"])
        .optional()
        .describe(
          "What it may change: nothing, after asking the person, or all it needs. never is best for a review and all " +
            "that only looks and tells. Without it as the person's new chats begin",
        ),
      report: REPORTS,
    }),
    run: async ({ message, title, folder, computer, agent, model, changes, report }, { signal }) => {
      const here = office.list().find(({ id }) => id === own);
      const mustHaveRoom = () => {
        if (office.working() >= MOST_AT_WORK)
          throw new Error(`${MOST_AT_WORK} chats work for you already. Wait until one is done`);
      };
      const there = office.far.computer(computer);
      if (there) {
        const work = { message, title, folder, agent: agent ?? here?.agent ?? "", model, changes, report };
        return await startThere(office, there, work, mustHaveRoom, signal);
      }
      const one = agentNamed(agent ?? here?.agent ?? "", office.agents());
      const wanted = folder ?? here?.cwd ?? "";
      if (!isAbsolute(wanted) || !statSync(wanted, { throwIfNoEntry: false })?.isDirectory())
        throw new Error(`${wanted} is not a folder. Give an absolute path`);
      const isHere = isSame(wanted, here?.cwd);
      // As this chat has it, or the list has the two apart.
      const place = isHere ? here!.cwd : wanted;
      const known = model === undefined ? [] : office.models(one.id);
      const chosen = model !== undefined && known.length > 0 ? modelNamed(model, known, one.name) : undefined;
      mustHaveRoom();
      // They said so themselves. But not that it may work elsewhere, or how much it may do.
      const isWanted = office.isNamed(one.id) && isHere && (changes === "never" || changes === "ask");
      if (!isWanted)
        await consent.get(ask, {
          id: `start ${JSON.stringify([one.id, place, message, model, changes])}`,
          // To work without a question is not in what was allowed for others.
          ...(changes !== "allowed" && { always: ALL, about: "chat" as const }),
          title: `Start a chat with ${one.name}`,
          text: `In ${place}${model === undefined ? "" : `, with the model ${chosen?.name ?? model}`}. ${changes ? `${CHANGES[changes]}. ` : ""}The two chats can then write to each other, and read what was said.${changes === "allowed" ? "" : " Always covers any later chat, with any agent and in any folder."}\n\n${message}`,
          once: changes === "allowed" ? "always" : true,
          bypassed: true,
        });
      mustHaveRoom();
      const id = office.begin(one.id, place, message, { title, reports: report, model: chosen?.id ?? model, changes });
      return `It has begun, as the chat ${id}${report ? ". You get a message when it is done" : ""}`;
    },
  });
}

function sendToChat(office: Office): OwnTool {
  const { own, consent, ask } = office;
  return define({
    name: SEND_TO_CHAT,
    title: "Write to another chat",
    description:
      "Sends a message to the agent of another chat, which sees that it is from you. It goes on with it at once, or " +
      "after what it does now. The first time the person is asked whether the two may write to each other.",
    reads: false,
    input: z.object({
      chat: z.string().describe("Its id, from start_chat, list_chats or a letter"),
      message: words(20_000),
      report: REPORTS,
    }),
    run: async ({ chat: id, message, report }, { signal }) => {
      if (office.far.chats.find(id)) return await sendThere(office, id, message, report, signal);
      const find = () => office.list().find((one) => one.id === id && isFullChat(one));
      const chat = find();
      if (!chat) throw new Error("There is no such chat. list_chats has those there are");
      if (id === own) throw new Error("This is the chat you are in");
      if (chat.agent === undefined) throw new Error("There is no chat here: no agent works in it");
      if (!office.isLinked(id)) {
        await consent.get(ask, {
          id: `write to ${id}`,
          title: "Write to another chat",
          text: `The agent wants to write to “${chat.title}”, whose agent then goes on with that. From then on the two can write to each other, and read what was said. The first message:\n\n${message}`,
          once: "always",
          bypassed: true,
        });
        office.link(id);
      }
      if (office.isAlone(id)) {
        await consent.get(ask, {
          id: `go on with ${id}`,
          title: "Let two chats go on",
          text: `This chat and “${chat.title}” have written to each other for a while, without a word of yours. The next message:\n\n${message}`,
          once: "always",
          bypassed: true,
        });
        office.goOn(id);
      }
      const now = find();
      if (!now) throw new Error("This chat does not exist any more");
      office.send(id, message, report);
      return sentTo(now.status);
    },
  });
}

function waitForChat(office: Office): OwnTool {
  const { own, list, isLinked, hears, waitsInScript, outcome } = office;
  return define({
    name: WAIT_FOR_CHAT,
    title: "Wait for another chat",
    description:
      "Only for an agent in a workflow script, to which nothing can come later: waits until a chat that it gave work is " +
      "done, and answers with what that one said last. It waits for less than a minute: call it again then.",
    reads: true,
    input: z.object({
      chat: z.string().describe("Its id, from start_chat"),
      script: z.boolean().default(false).describe("You are an agent in a workflow script"),
    }),
    run: async ({ chat: id, script }, { signal }) => {
      if (office.far.chats.find(id)) return await waitThere(office, id, script, signal);
      const find = () => list().find((one) => one.id === id);
      if (id === own || !find() || !isLinked(id)) throw new Error("You have given no work to such a chat");
      // Each would wait for the other.
      if (list().find((one) => one.id === own)?.startedBy === id)
        throw new Error("This chat gave you your work, and hears of it when your turn ends");
      // Else it holds up the turn, and what the others say meanwhile, and hears all of it twice.
      if (!script && hears(id)) return COMES_BY_ITSELF;
      if (script) waitsInScript(id);
      for (const until = Date.now() + ANSWER_MS; ; await Bun.sleep(LOOK_MS)) {
        signal?.throwIfAborted();
        const chat = find();
        if (!chat) throw new Error("This chat does not exist any more");
        const done = outcome(id);
        if (done) return inWords(done);
        if (Date.now() < until) continue;
        return goesOn(chat.status);
      }
    },
  });
}
