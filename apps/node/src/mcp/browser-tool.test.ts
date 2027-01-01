import { expect, test } from "bun:test";

import { Bench } from "../bench";
import type { Hand } from "../bench/web/act";
import { AWAY } from "../bench/web/agent-browser";
import type { Look } from "../bench/web/look";
import type { WebPages } from "../bench/web/pages";
import { Consent } from "./consent";
import { pageTools } from "./page-tools";
import { runTool } from "./tool";

const PAGE = "http://localhost:5173/";
const PAY = "https://pay.example/";
const FRAME = "0123456789ABCDEF0123456789ABCDEF";

type Call = { isFree: (url: string) => boolean; onRefused: (url: string) => void };

/** Uses a page with a frame of another site in it, as the person answers. `refuses`: how agent-browser says it. */
function use(args: string[], answer: string, refuses: (call: Call) => string) {
  const [asked, ran]: [string[], string[][]] = [[], []];
  const look = {
    settled: () => Promise.resolve(true),
    where: () => Promise.resolve({ url: PAGE, document: "a" }),
    inside: () => Promise.resolve([{ id: FRAME, url: PAY }]),
  } as unknown as Look;
  const hand = {
    ...{ came: { windows: [], files: false, downloads: [] }, isBusy: false },
    quiet: () => Promise.resolve(),
    files: () => Promise.resolve([]),
  } as unknown as Hand;
  const agentBrowser = {
    run: (_tab: string, args: string[], call: Call) => {
      ran.push(args);
      return call.isFree(PAY) ? Promise.resolve("in it") : Promise.reject(new Error(refuses(call)));
    },
  };
  const web = {
    ...{ isOpen: () => true, isClosed: () => false, isYours: () => false, agentBrowser },
    act: (_id: string, _url: string, _who: object, does: (look: Look, hand: Hand) => Promise<unknown>) =>
      does(look, hand),
  } as unknown as WebPages;
  const ask = (title: string) => (asked.push(title), Promise.resolve(answer));
  const tools = pageTools(new Bench([{ id: "w", kind: "web", url: PAGE }], () => {}), {
    ...{ web, cwd: "/", isVeynode: () => false, isTaken: () => false, consent: new Consent(), ask },
    pointer: { name: "Agent" },
  });
  return runTool(tools, "agent_browser", { tab: "w", args }).then(({ content: [said], isError = false }) => ({
    ...{ asked, ran: ran.length, isError },
    text: said?.type === "text" ? said.text : "",
  }));
}
const isUnknown = () => `Frame ${FRAME} not found in active tab`;
const isAway = ({ onRefused }: Call) => (onRefused(PAY), AWAY);

test("the person is asked for a frame of another site, and then the command goes on, also when allowed but once", async () => {
  for (const [args, refuses] of [
    [["frame", "#x"], isUnknown],
    [["get", "text", "#total"], isAway],
  ] as const) {
    const { asked, ran, isError, text } = await use([...args], "once", refuses);
    expect([asked, ran, isError, text]).toEqual([["Control pay.example"], 2, false, "in it"]);
  }
  const { asked, ran, isError } = await use(["frame", "#x"], "no", isUnknown);
  expect([asked.length, ran, isError]).toEqual([1, 1, true]);
});

test("a batch that came to such a frame is not done twice", async () => {
  const { asked, ran, isError, text } = await use(["batch", "click #buy", "frame #x"], "once", isUnknown);
  expect([asked.length, ran, isError]).toEqual([1, 1, true]);
  expect(text).toContain("do what was not done");
});

test("nobody is asked for a frame when a command has failed by something else", async () => {
  const fails = ({ onRefused }: Call) => (onRefused(PAY), "No element #x");
  const { asked, ran, text } = await use(["click", "#x"], "once", fails);
  expect([asked, ran, text]).toEqual([[], 1, "No element #x"]);
});
