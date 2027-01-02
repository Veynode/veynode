import { placeAmongAll, setNewerApart, packFrame } from "@veynode/protocol";

import { join } from "node:path";

import { configured, type Drafts } from "../../acp/drafts";
import type { Following } from "../../acp/following";
import type { History } from "../../acp/history";
import type { LiveLog } from "../../acp/live-log";
import { callOf } from "../../acp/outline";
import { logAfter, logBefore, logFrom, pick } from "../../acp/parts";
import { partOf, pictureIn, withoutPictures } from "../../acp/pictures";
import { subagentCall, subagentPicture, subagentTalk } from "../../acp/subagent";
import { toldState } from "../../acp/session-state";
import type { Sessions } from "../../acp/sessions";
import { plainPath } from "../../programs";
import type { Moving } from "../moving";
import type { Notices } from "../notices";
import { pulls } from "../pulls";
import type { SettingUp } from "../setting-up";
import type { AnswersTo } from "./answer";

type Parts = {
  sessions: Sessions;
  drafts: Drafts;
  live: LiveLog;
  notices: Notices;
  following: Following;
  setting: SettingUp;
  mover: Moving;
  history: History;
};

/** The chats: what is said in them, their tabs, and those the agents began without Veynode. */
export function sessionAnswers(parts: Parts): AnswersTo<"session" | "history" | "bench"> {
  const { sessions, drafts, live, notices, following, setting, mover, history } = parts;
  const pullsOf = pulls();
  return {
    "session/create": (params, { data }) => {
      const session =
        drafts.take(params) ??
        sessions.create(params.agent, params.cwd, Object.entries(params.config), { folders: params.folders });
      sessions.dropDraft(data.draft?.id);
      data.draft = { id: session.id, params };
      return session;
    },
    "session/set_up": async (params, { data }) => {
      const { id, agent, config, prompt, promptId, ...bring } = params;
      const before = sessions.setUpBy(id);
      const setup = before ? undefined : (setting.same(bring) ?? (await setting.begin({ id, ...bring })));
      // Asked twice at once, both come here one after the other.
      const chat =
        before ??
        sessions.createFor(setup!, {
          ...{ agent, cwd: plainPath(join(setup!.folder, bring.within)), config: Object.entries(config) },
          ...{ like: data.draft?.id, by: id },
        });
      if (prompt) chat.prompt(prompt, promptId);
      sessions.dropDraft(data.draft?.id);
      delete data.draft;
      // It may have come further meanwhile, or be there already.
      const now = setting.get(chat.setUpBy.setup ?? "");
      if (now) chat.setUp(now);
      return chat.session;
    },
    "session/setup": async ({ sessionId, to }) => {
      const chat = sessions.withAgent(sessionId);
      const id = chat.setUpBy.setup;
      if (id === undefined) {
        if (to === "stop") mover.stay(sessionId);
        else if (to === "again" || to === "git") mover.goesOn(sessionId, to);
        return null;
      }
      if (to === "git") await setting.installGit(id);
      else if (to === "fix") {
        const text = setting.toFix(id);
        chat.promptFirst(text);
        setting.anyway(id);
      } else setting[to](id);
      return null;
    },
    "session/open": async (params, { data }) => {
      const unread = sessions.unread(params.sessionId);
      if (unread) await following.fill(unread);
      const session = sessions.get(params.sessionId);
      // This page gets it with the answer, the others before.
      live.flush(params.sessionId);
      if (!data.open.has(params.sessionId)) data.open.set(params.sessionId, Date.now());
      data.paused.delete(params.sessionId);
      notices.look();
      const { events, ...part } = logAfter(session.written, params);
      const { bench } = session.state;
      const state = { ...toldState(session.state), bench: setNewerApart(bench), allowed: session.allowed };
      const commandsAs = state.commands.length > 0 ? Bun.hash(JSON.stringify(state.commands)).toString(36) : undefined;
      if (commandsAs !== undefined && params.knows?.includes(commandsAs)) state.commands = [];
      return { state, commandsAs, ...part, events: withoutPictures(events, session) };
    },
    "session/earlier": (params) => {
      const session = sessions.get(params.sessionId);
      const { events, earlier } = logBefore(session.written, params.before);
      return { events: withoutPictures(events, session), earlier };
    },
    "session/later": ({ sessionId, from }) => {
      // It is up to date with this answer: what it has in it does not come once more.
      live.flush(sessionId);
      const session = sessions.get(sessionId);
      const { events, later } = logFrom(session.written, from);
      return { events: withoutPictures(events, session), later };
    },
    "session/pick": (params) => pick(sessions.get(params.sessionId), params),
    "session/picture": async ({ sessionId, name, channel, ...which }, socket) => {
      const { events, state } = sessions.get(sessionId);
      const { part, ...picture } = await partOf(
        // Those of a subagent's transcript are in no log.
        (await subagentPicture(sessionId, name)) ?? pictureIn(events, [...state.queue, ...(state.later ?? [])], name),
        which,
      );
      socket.send(packFrame(channel, part));
      return picture;
    },
    "session/pulls": () => pullsOf(sessions.onBranches()),
    "session/search": (params, { data }) => {
      data.search?.abort();
      data.search = new AbortController();
      return sessions.search(params, data.search.signal);
    },
    "session/find": async (params, { data }) => {
      const finds = (data.finds ??= new Map());
      const find = new AbortController();
      finds.get(params.sessionId)?.abort();
      finds.set(params.sessionId, find);
      try {
        return await sessions.withAgent(params.sessionId).findSaid(params, find.signal);
      } finally {
        if (finds.get(params.sessionId) === find) finds.delete(params.sessionId);
      }
    },
    "session/call": (params) => {
      const session = sessions.get(params.sessionId);
      return withoutPictures(callOf(session.events, params.toolCallId), session);
    },
    "session/subagent": (params) => subagentTalk(sessions.withAgent(params.sessionId).subagents, params),
    "session/subagent_call": (params) => subagentCall(sessions.withAgent(params.sessionId).subagents, params),
    "session/leave": (params, { data }) => {
      notices.leave(data, params.sessionId);
      data.open.delete(params.sessionId);
      data.paused.delete(params.sessionId);
      notices.look();
      return null;
    },
    "session/pause": ({ sessionId }, { data }) => {
      if (data.open.has(sessionId)) data.paused.add(sessionId);
      return null;
    },
    "session/prompt": ({ sessionId, prompt, id, first, front }, { data }) => {
      const session = sessions.withAgent(sessionId);
      if (first && !session.hasHeard(id) && !drafts.claim(sessionId, data.draft?.id))
        throw new Error("This chat was begun from somewhere else");
      session.adopt();
      session.front = front;
      session.prompt(prompt, id);
      return null;
    },
    "session/send_later": ({ sessionId, prompt, id, at }) => {
      const session = sessions.withAgent(sessionId);
      session.adopt();
      session.promptLater(prompt, id, at);
      return null;
    },
    "session/unqueue": (params) => sessions.withAgent(params.sessionId).unqueue(params.promptId, params.again),
    "session/sent": ({ sessionId, seq }) => sessions.withAgent(sessionId).sent(seq),
    "session/edit_stops": ({ sessionId, seq }) => sessions.withAgent(sessionId).editStops(seq),
    "session/restore_preview": ({ sessionId, seq }) => sessions.withAgent(sessionId).checkpoints.preview(seq),
    "session/edit": ({ sessionId, seq, prompt, id, stops, restore }) => {
      const session = sessions.withAgent(sessionId);
      session.adopt();
      session.edit(seq, prompt, id, stops, restore);
      return null;
    },
    "session/branch": ({ sessionId, seq }) => sessions.branch(sessionId, seq),
    "session/move": async (params) => await mover.move(params),
    "session/move_when_done": async (params) => {
      await mover.plan(params);
      return null;
    },
    "session/move_back": async (params) => await mover.moveBack(params),
    "session/stay": ({ sessionId }) => {
      mover.stay(sessionId);
      return null;
    },
    "session/places": async (params) => await mover.places(params),
    "session/find_copy": async (params) => await mover.findCopy(params),
    "session/take": async (params) => await mover.take(params),
    "session/taken": async ({ move }) => await mover.taken(move),
    "session/cancel": async ({ sessionId, stay }) => {
      await sessions.withAgent(sessionId).cancel(stay ? "stop" : "send");
      return null;
    },
    "session/shell": async ({ sessionId, command }) => {
      const session = sessions.withAgent(sessionId);
      session.adopt();
      await session.runShell(command);
      return null;
    },
    "session/prompts": ({ sessionId }) => sessions.promptsFor(sessionId),
    "session/retry": async (params) => {
      await sessions.withAgent(params.sessionId).retry();
      return null;
    },
    "session/go_on": (params) => {
      sessions.withAgent(params.sessionId).goOnAfterLimit(params.on);
      return null;
    },
    "session/stop_task": async (params) => {
      await sessions.withAgent(params.sessionId).stopTask(params.taskId);
      return null;
    },
    "session/task_detail": ({ sessionId, id, agent }) => sessions.withAgent(sessionId).taskDetail(id, agent),
    "session/goal": async (params) => {
      await sessions.withAgent(params.sessionId).controlGoal(params.action);
      return null;
    },
    "session/folders": (params) => {
      sessions.setFolders(params.sessionId, params.folders);
      return null;
    },
    "session/see_tasks": async (params) => {
      sessions.withAgent(params.sessionId).seeTasks();
      return null;
    },
    "session/answer": (params) => {
      sessions.get(params.sessionId).answer(params.requestId, params.answer);
      return null;
    },
    "session/disallow": ({ sessionId, id }) => {
      sessions.get(sessionId).disallow(id);
      return null;
    },
    "session/run": ({ sessionId, requestId }) => {
      sessions.withAgent(sessionId).runCommand(requestId);
      return null;
    },
    "session/secret": async ({ sessionId, requestId, secret }) => {
      await sessions.withAgent(sessionId).giveSecret(requestId, secret);
      return null;
    },
    "session/configure": async (params, { data }) => {
      await sessions.configure(params.sessionId, params.configId, params.value);
      if (data.draft?.id === params.sessionId) data.draft = configured(data.draft, params);
      return null;
    },
    "session/agent": (params) => {
      sessions.changeAgent(params.sessionId, params.agent);
      return null;
    },
    "session/open_empty": (params) => sessions.openEmpty(params),
    "session/rename": (params) => {
      sessions.get(params.sessionId).rename(params.title);
      return null;
    },
    "session/suggest_title": async (params) => {
      return await sessions.withAgent(params.sessionId).suggestTitle();
    },
    "session/archive": (params) => {
      sessions.archive(params.sessionId, params.archived);
      return null;
    },
    "session/pin": (params) => {
      sessions.get(params.sessionId).pin(params.pinned);
      return null;
    },
    "session/icon": (params) => {
      sessions.get(params.sessionId).setIcon(params.icon);
      return null;
    },
    "session/context": async (params) => {
      // Awaited here: Bun takes one that fails at once for an error nobody handles.
      return await sessions.withAgent(params.sessionId).context();
    },
    "session/quota": async (params) => {
      return await sessions.withAgent(params.sessionId).quota(params.wake);
    },
    "session/remove": (params) => {
      sessions.remove(params.sessionId);
      return null;
    },
    "history/list": async (params) => {
      const { agent, query, limit } = params;
      return await history.list(agent, query, limit, (id) => sessions.of(agent, id) !== undefined);
    },
    "history/import": async (params) => {
      const { agent, id } = params;
      return sessions.of(agent, id) ?? sessions.add(agent, await history.read(agent, id));
    },
    "bench/open": async (params, { data }) => {
      const id = await sessions.openTab(params, data.remote !== undefined);
      // It may be one that the agent has opened before.
      sessions.get(params.sessionId).bench.see(id);
      return id;
    },
    "bench/close": (params) => {
      sessions.get(params.sessionId).bench.close(params.tabIds);
      return null;
    },
    "bench/move": (params) => {
      const { bench } = sessions.get(params.sessionId);
      const others = bench.state.tabs.filter(({ id }) => id !== params.tabId);
      bench.move(params.tabId, params.all ? params.to : placeAmongAll(others, params.to));
      bench.keep(params.tabId);
      return null;
    },
    "bench/list": ({ sessionId }) => sessions.get(sessionId).bench.state.tabs,
    "bench/keep": (params) => {
      sessions.get(params.sessionId).bench.see(params.tabId);
      return null;
    },
    "bench/go": ({ sessionId, tabId, path, of }) => {
      sessions.get(sessionId).bench.go(tabId, path, of);
      return null;
    },
    "bench/send": (params) => sessions.sendTab(params.sessionId, params.tabId, params.to),
    "bench/reopen": (params) => sessions.get(params.sessionId).bench.reopen(params.tabId),
  };
}
