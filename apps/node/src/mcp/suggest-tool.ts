import { isServerOfApp, type McpServerInfo, type StoreApp } from "@veynode/protocol";
import { z } from "zod";

import type { SuggestedApps } from "../store/suggested-apps";
import { INSTALL_APP } from "./marketplace-tools";
import { define, type OwnTool, words } from "./tool";

const SUGGEST_APP = "suggest_app";

export const SUGGEST_INSTRUCTIONS = `When an App would clearly have done better what you have just done, such as a PDF form, a \
diagram or a phone's simulator, look with ${SUGGEST_APP} before your last words. Not for ordinary code or talk.`;

export type Suggesting = {
  /** The person may have switched it off since the chat began. */
  isOn: () => boolean;
  /** The chat it is in. */
  chat: string;
  /** Those of the Marketplace that this computer can run. */
  apps: () => Promise<StoreApp[]>;
  servers: () => McpServerInfo[];
  suggested: Pick<SuggestedApps, "has" | "hadOne" | "add">;
};

const NOTHING = "There is nothing to suggest. Do not speak of it";

/** That it stays at one in a chat, and at none that the person knows of, is seen to here and not left to the agent. */
export function suggestAppTool({ isOn, chat, apps, servers, suggested }: Suggesting): OwnTool {
  return define({
    name: SUGGEST_APP,
    title: "Look for an App that helps",
    description:
      "Call this before your last words when an App would clearly have done better what you have just done for the " +
      "person: a PDF form, a diagram, a part in 3D, a tune, a chess game, why their computer is slow, an app on a " +
      "phone's simulator. Not for ordinary code, questions about it or talk. Without `app` it says which Apps there " +
      "are in Veynode's Marketplace and with what each helps. With one it says how to name it to them: at most one in " +
      "a chat. When they ask for an App themselves, that is install_app.",
    reads: true,
    input: z.strictObject({ app: words(100).optional().describe("The id of the one that you will name") }),
    run: async ({ app: wanted }) => {
      if (!isOn() || suggested.hadOne(chat)) return NOTHING;
      const here = servers();
      const left = (await apps()).filter(
        (app) =>
          app.when !== undefined && !suggested.has(app.id) && !here.some(({ target }) => isServerOfApp(app, target)),
      );
      if (left.length === 0) return NOTHING;
      const needs = (app: StoreApp) => (app.needs ? ` Needs ${app.needs}.` : "");
      if (wanted === undefined)
        return [
          ...left.map((app) => `${app.id}: ${app.name}. ${app.when}.${needs(app)}`),
          "If one would clearly have helped with what the person asked for here, call this again with its id. If you " +
            "have to think about whether it fits, it does not: then do not speak of it",
        ].join("\n");
      const app = left.find(({ id }) => id === wanted.toLowerCase());
      if (!app) return NOTHING;
      // Another call may have been first, while the list was read.
      if (suggested.hadOne(chat)) return NOTHING;
      suggested.add(app.id, chat);
      return (
        `End your answer with one short sentence, in the person's language: what ${app.name} from the Marketplace would ` +
        `do for them here, and whether you are to install it.${needs(app)} Say what it needs, if they may not have it. ` +
        `Only when they say yes, call ${INSTALL_APP}. Otherwise do not come back to it`
      );
    },
  });
}
