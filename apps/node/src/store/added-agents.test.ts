import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { agentPlace } from "../acp/agent-keeper";
import { AddedAgentStore } from "./added-agents";

let home: string;
beforeEach(() => void (home = mkdtempSync(join(tmpdir(), "veynode-added-"))));
afterEach(() => rmSync(home, { recursive: true, force: true }));

const mine = { name: "Mine", program: { command: "mine acp", env: {} } };

test("where the node meets the host of the agents is no file of the added ones, on any system", () => {
  new AddedAgentStore(home).set("mine", mine);
  for (const windows of [true, false]) writeFileSync(join(home, agentPlace(windows)), '{"port":1,"token":"t"}');
  expect(new AddedAgentStore(home).all()).toEqual({ mine });
});

test("the port and token that the host once wrote among them are taken out, and the agents stay", () => {
  const file = join(home, "agents.json");
  writeFileSync(file, JSON.stringify({ port: 1, token: "t", mine }));
  expect(new AddedAgentStore(home).all()).toEqual({ mine });
  expect(JSON.parse(readFileSync(file, "utf8"))).toEqual({ mine });
});
