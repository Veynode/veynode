import type { AgentInfo, SignInPage } from "@veynode/protocol";

import type { KnownAgents } from "../../acp/known-agents";
import { IN_TERMINAL, UNSEEN } from "../../acp/own-sign-in";
import type { Sessions } from "../../acp/sessions";
import { send } from "../socket";
import type { AnswersTo } from "./answer";

type Parts = { agents: KnownAgents; sessions: Sessions };

/** The coding agents: which there are, installing them, signing in to them. */
export function agentAnswers({ agents, sessions }: Parts): AnswersTo<"agent"> {
  let listing: Promise<AgentInfo[]> | undefined;
  /** One changed: who asks from now on is not to hear what was so before. */
  const changesAgent = async <T>(doing: Promise<T>): Promise<T> => await doing.finally(() => (listing = undefined));

  return {
    "agent/list": async ({ quick }) => {
      if (quick) return await agents.list(true);
      // Whoever asks meanwhile gets the same answer.
      if (listing) return await listing;
      const now = agents.list().finally(() => {
        if (listing === now) listing = undefined;
      });
      listing = now;
      return await now;
    },
    "agent/store": () => agents.store(),
    "agent/size": ({ id }) => agents.size(id),
    "agent/install": async ({ id, inTerminal }) => {
      const line = agents.find(id)?.install;
      if (inTerminal && line !== undefined) return sessions.install(id, line);
      await changesAgent(agents.install(id));
      return null;
    },
    "agent/update": async ({ id }) => {
      await changesAgent(sessions.update(id));
      return null;
    },
    "agent/add": async (params) => {
      await changesAgent(agents.add(params));
      return null;
    },
    "agent/remove": ({ id }) => {
      agents.remove(id);
      listing = undefined;
      return null;
    },
    "agent/sign_ins": ({ id }) => agents.signIns(id),
    "agent/sign_in": async ({ id, way, keys, attempt = "", goesOn }, socket) => {
      const isAway = socket.data.remote !== undefined;
      const onPage = (page: SignInPage) => send(socket, { event: "agent_sign_in", agent: id, ...page });
      if (goesOn) {
        await changesAgent(agents.going.join(id, attempt, onPage));
        return null;
      }
      const isAdded = agents.find(id)?.isAdded;
      if (way === undefined || (way === IN_TERMINAL && !isAdded)) {
        agents.going.stop(id);
        return sessions.signInWithItself(id, isAway);
      }
      if (way === UNSEEN && !isAdded) {
        await changesAgent(sessions.signInUnseen(id, isAway, attempt, onPage));
        return null;
      }
      const line = await changesAgent(agents.signIn(id, way, onPage, keys, attempt));
      return line === null ? null : sessions.signIn(id, line);
    },
    "agent/sign_in_code": ({ id, code }) => {
      agents.going.give(id, code);
      return null;
    },
    "agent/sign_in_stop": ({ id }) => {
      agents.going.stop(id);
      return null;
    },
    "agent/named": () => sessions.namedForPage(),
  };
}
