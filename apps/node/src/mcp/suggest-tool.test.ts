import { expect, test } from "bun:test";
import type { McpServerInfo, StoreApp } from "@veynode/protocol";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { SuggestedApps } from "../store/suggested-apps";
import { suggestAppTool } from "./suggest-tool";
import { runTool } from "./tool";

const about = { by: "Ann", website: "https://dice.example", hasPicture: false, args: [] };
const APPS: StoreApp[] = [
  { ...about, id: "dice", name: "Dice", what: "Dice", when: "Rolling dice", npm: "@ann/dice" },
  { ...about, id: "maps", name: "Maps", what: "Maps", when: "Drawing maps", npm: "@ann/maps" },
  { ...about, id: "here", name: "Here", what: "Here", when: "Being here", npm: "@ann/here" },
  { ...about, id: "quiet", name: "Quiet", what: "Quiet", npm: "@ann/quiet" },
];
const NOTHING = "There is nothing to suggest";

test("one App in a chat, and none twice on a computer, also after a restart", async () => {
  const home = mkdtempSync(join(tmpdir(), "suggested-"));
  try {
    let isOn = true;
    const ask = async (chat: string, app?: string) => {
      const tool = suggestAppTool({
        ...{ isOn: () => isOn, chat, apps: () => Promise.resolve(APPS), suggested: new SuggestedApps(home) },
        servers: () => [{ name: "mine", target: "npx -y @ann/here@latest" } as McpServerInfo],
      });
      const { content } = await runTool([tool], "suggest_app", app === undefined ? {} : { app });
      return content[0]?.type === "text" ? content[0].text : "";
    };
    const idsIn = (text: string) => [...text.matchAll(/^(\w+): /gm)].map(([, id]) => id);
    // To look is not to name one.
    expect(idsIn(await ask("a"))).toEqual(["dice", "maps"]);
    for (const not of ["here", "quiet", "what"]) expect(await ask("a", not)).toStartWith(NOTHING);
    expect(await ask("a", "dice")).toContain("Dice from the Marketplace");
    for (const again of [undefined, "dice", "maps"]) expect(await ask("a", again)).toStartWith(NOTHING);
    expect(await ask("b", "dice")).toStartWith(NOTHING);
    expect(idsIn(await ask("b"))).toEqual(["maps"]);
    isOn = false;
    expect(await ask("b", "maps")).toStartWith(NOTHING);
  } finally {
    rmSync(home, { recursive: true });
  }
});
