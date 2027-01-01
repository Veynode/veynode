import type { ScheduledTask } from "@veynode/protocol";

import { ANSWER_MS, left } from "./consent";
import { agentNamed, CHANGES, COMES_BY_ITSELF, goesOn, inWords, type Office, sentTo } from "./office";
import type { OtherComputer } from "./other-computer";

type Wanted = {
  message: string;
  title: string;
  folder: string | undefined;
  agent: string;
  model: string | undefined;
  changes: ScheduledTask["changes"] | undefined;
  report: boolean;
};

export async function startThere(
  { far, consent, ask }: Office,
  there: OtherComputer,
  { message, title, folder, agent, model, changes, report }: Wanted,
  mustHaveRoom: () => void,
  signal: AbortSignal | undefined,
): Promise<string> {
  const began = Date.now();
  const ends = far.until(signal);
  mustHaveRoom();
  await far.opened(there, began, ends);
  const one = agentNamed(agent, await there.chats.agents());
  const where = folder === undefined ? "Without a folder" : `In ${folder}`;
  const need = {
    id: `start ${JSON.stringify([there.id, one.id, folder, message, model, changes])}`,
    // To work without a question is not in what was allowed for others.
    ...(changes !== "allowed" && {
      always: { id: `start chats ${there.id}`, title: `Start chats on ${there.name}` },
      about: "chat" as const,
    }),
    title: `Start a chat with ${one.name} on ${there.name}`,
    text: `${where}${model === undefined ? "" : `, with the model ${model}`}. ${changes ? `${CHANGES[changes]}. ` : ""}This chat can then write to it, and hears what it said last.${changes === "allowed" ? "" : ` Always covers any later chat on ${there.name}, with any agent and in any folder.`}\n\n${message}`,
    once: changes === "allowed" ? ("always" as const) : true,
    bypassed: true as const,
  };
  await consent.get(ask, need, left(began), ends);
  ends.throwIfAborted();
  mustHaveRoom();
  const id = await far.chats.begin(there, { agent: one, folder, message, title, model, changes, reports: report });
  return `It has begun on ${there.name}, as the chat ${id}${report ? ". You get a message when it is done" : ""}. read_chat cannot read it: what it said last is all you get`;
}

export async function sendThere(
  office: Office,
  id: string,
  message: string,
  report: boolean,
  signal: AbortSignal | undefined,
): Promise<string> {
  const { far, consent, ask } = office;
  const began = Date.now();
  const ends = far.until(signal);
  const { title } = far.chats.find(id)!;
  const there = far.chats.find(id)!.there();
  await far.opened(there, began, ends);
  if (office.isAlone(id)) {
    const need = {
      id: `go on with ${id}`,
      title: "Let two chats go on",
      text: `This chat and “${title}” on ${there.name} have written to each other for a while, without a word of yours. The next message:\n\n${message}`,
      once: "always" as const,
      bypassed: true as const,
    };
    await consent.get(ask, need, left(began), ends);
    ends.throwIfAborted();
    office.goOn(id);
  }
  const status = await far.chats.send(id, message, report);
  far.wrote(id);
  return sentTo(status);
}

export async function waitThere(
  { far }: Office,
  id: string,
  isScript: boolean,
  signal: AbortSignal | undefined,
): Promise<string> {
  if (!isScript && far.chats.hears(id)) return COMES_BY_ITSELF;
  if (isScript) far.waitsInScript(id);
  const said = await far.chats.outcome(id, ANSWER_MS, far.until(signal));
  if ("gone" in said) throw new Error(said.gone);
  return said.outcome ? inWords(said.outcome) : goesOn(said.status);
}
